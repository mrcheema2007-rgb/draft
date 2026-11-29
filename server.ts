import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { registerSupabaseApi } from './server/supabaseApi';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

function isOriginAllowed(origin: string, host: string): boolean {
  if (!origin) return false;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (host && (cleanOrigin === `https://${host}` || cleanOrigin === `http://${host}`)) {
    return true;
  }
  if (ALLOWED_ORIGINS.has(cleanOrigin)) {
    return true;
  }
  if (
    process.env.NODE_ENV !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin)
  ) {
    return true;
  }
  return false;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = String(req.headers.origin || '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');

  if (origin && isOriginAllowed(origin, host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'al-haseeb-electric-store-api',
    timestamp: new Date().toISOString()
  });
});

// Security & Session Configuration
const SESSION_COOKIE_NAME = 'al_haseeb_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const SESSION_SECRET = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : crypto.randomBytes(32).toString('hex'));
if (process.env.NODE_ENV === 'production' && SESSION_SECRET.length < 32) {
  console.warn('SESSION_SECRET must be set to a stable random value of at least 32 characters.');
}
const ENV_ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const ENV_ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const ENV_ADMIN_FULL_NAME = (process.env.ADMIN_FULL_NAME || '').trim();

const DEFAULT_ADMIN_PERMISSIONS = {
  viewDashboard: true,
  viewBills: true,
  viewStock: true,
  viewKhata: true,
  viewLowStock: true,
  canSyncData: true
};

const DEFAULT_STAFF_PERMISSIONS = {
  viewDashboard: true,
  viewBills: true,
  viewStock: true,
  viewKhata: false,
  viewLowStock: true,
  canSyncData: false
};

interface ActiveSession {
  sessionId: string;
  userId: string;
  expiresAt: number;
}

const activeSessions = new Map<string, ActiveSession>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(ip: string, keyPrefix: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  const key = `${keyPrefix}:${ip}`;
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function normalizeUsername(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,30}$/.test(username);
}

function constantTimeCompare(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signSessionToken(sessionId: string, userId: string, expiresAt: number): string {
  const payload = `${sessionId}.${userId}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): ActiveSession | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [sessionId, userId, expiresRaw, sig] = parts;
  const expiresAt = Number(expiresRaw);
  if (!sessionId || !userId || !Number.isFinite(expiresAt) || !sig) return null;
  if (expiresAt <= Date.now()) {
    activeSessions.delete(sessionId);
    return null;
  }
  const payload = `${sessionId}.${userId}.${expiresRaw}`;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  if (sig.length !== expectedSig.length) return null;
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  // Stateless signed sessions work across Vercel serverless instances.
  return { sessionId, userId, expiresAt };
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      cookies[k] = decodeURIComponent(v);
    }
  }
  return cookies;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly'
  ];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly'
  ];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function sanitizeUser(user: any) {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    role: user.role === 'admin' ? 'admin' : 'staff',
    isActive: Boolean(user.isActive),
    permissions: user.role === 'admin'
      ? { ...DEFAULT_ADMIN_PERMISSIONS }
      : { ...DEFAULT_STAFF_PERMISSIONS, ...(user.permissions || {}) },
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null
  };
}

function revokeUserSessions(userId: string, exceptSessionId?: string) {
  for (const [sid, sess] of activeSessions.entries()) {
    if (sess.userId === userId && sid !== exceptSessionId) activeSessions.delete(sid);
  }
  if (cachedData) {
    const matching = (cachedData.issuedSessions || []).filter((session: any) => session.userId === userId && session.sessionId !== exceptSessionId).map((session: any) => session.sessionId);
    cachedData.revokedSessions = [...new Set([...(cachedData.revokedSessions || []), ...matching])].slice(-5000);
    cachedData.issuedSessions = (cachedData.issuedSessions || []).filter((session: any) => session.userId !== userId || session.sessionId === exceptSessionId);
    saveData(cachedData);
  }
}

function createSessionForUser(req: Request, res: Response, userId: string): string {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  activeSessions.set(sessionId, { sessionId, userId, expiresAt });
  if (cachedData) {
    cachedData.issuedSessions = [...(cachedData.issuedSessions || []), { sessionId, userId, expiresAt }].slice(-5000);
    saveData(cachedData);
  }
  const token = signSessionToken(sessionId, userId, expiresAt);
  setSessionCookie(req, res, token);
  return token;
}

interface AuthedRequest extends Request {
  authUser?: any;
  sessionId?: string;
  authToken?: string;
}

// Initial mock data store
const DATA_FILE = path.join(__dirname, 'data_store.json');

// Initial seed products for an authentic electric store
const INITIAL_PRODUCTS = [
  {
    id: "prod-1",
    accessId: "1001",
    sku: "CBL-PAK-7029",
    barcode: "896100170291",
    name: "Pakistan Cables 7/.029 Copper Single Core (90m)",
    nameUrdu: "",
    category: "Cables & Wires",
    categoryUrdu: "",
    brand: "Pakistan Cables",
    unit: "Coil (90m)",
    quantity: 18,
    minStockAlert: 5,
    costPrice: 8200,
    salePrice: 9400,
    location: "Rack A-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Pure 99.9% Electrolytic Copper Wire"
  },
  {
    id: "prod-2",
    accessId: "1002",
    sku: "CBL-PAK-3029",
    barcode: "896100130298",
    name: "Pakistan Cables 3/.029 Copper Single Core (90m)",
    nameUrdu: "",
    category: "Cables & Wires",
    categoryUrdu: "",
    brand: "Pakistan Cables",
    unit: "Coil (90m)",
    quantity: 24,
    minStockAlert: 8,
    costPrice: 4200,
    salePrice: 4850,
    location: "Rack A-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Standard house wiring coil"
  },
  {
    id: "prod-3",
    accessId: "1003",
    sku: "CBL-FLX-40MM",
    barcode: "896100140023",
    name: "GM Flexible 4mm 2-Core Heavy Duty Wire",
    nameUrdu: "",
    category: "Cables & Wires",
    categoryUrdu: "",
    brand: "GM Cables",
    unit: "Meters",
    quantity: 140,
    minStockAlert: 30,
    costPrice: 95,
    salePrice: 125,
    location: "Drum Stand D-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "For AC & Inverter wiring per meter"
  },
  {
    id: "prod-4",
    accessId: "1004",
    sku: "BRK-SCH-SP16",
    barcode: "896200216010",
    name: "Schneider Electric 16A Single Pole Circuit Breaker",
    nameUrdu: "",
    category: "Circuit Breakers",
    categoryUrdu: "",
    brand: "Schneider",
    unit: "Pcs",
    quantity: 35,
    minStockAlert: 10,
    costPrice: 750,
    salePrice: 950,
    location: "Shelf B-2",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "6kA breaking capacity C-Curve"
  },
  {
    id: "prod-5",
    accessId: "1005",
    sku: "BRK-CHN-DP32",
    barcode: "896200232025",
    name: "Chint 32A Double Pole Main Isolator Breaker",
    nameUrdu: "",
    category: "Circuit Breakers",
    categoryUrdu: "",
    brand: "Chint",
    unit: "Pcs",
    quantity: 12,
    minStockAlert: 4,
    costPrice: 1100,
    salePrice: 1450,
    location: "Shelf B-2",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Heavy duty main control switch"
  },
  {
    id: "prod-6",
    accessId: "1006",
    sku: "BRK-CHN-DP63",
    barcode: "896200263012",
    name: "Chint 63A Double Pole Main Breaker with Enclosure",
    nameUrdu: "",
    category: "Circuit Breakers",
    categoryUrdu: "",
    brand: "Chint",
    unit: "Pcs",
    quantity: 4,
    minStockAlert: 5,
    costPrice: 1850,
    salePrice: 2350,
    location: "Shelf B-3",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Low stock alert: reorder needed!"
  },
  {
    id: "prod-7",
    accessId: "1007",
    sku: "LGT-SMD-12W",
    barcode: "896300312001",
    name: "Osaka 12W LED Bulb (Cool Day Light - Pin/Screw)",
    nameUrdu: "",
    category: "Lighting & LEDs",
    categoryUrdu: "",
    brand: "Osaka",
    unit: "Pcs",
    quantity: 85,
    minStockAlert: 20,
    costPrice: 230,
    salePrice: 320,
    location: "Display Rack 1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "1 Year Official Warranty replacement"
  },
  {
    id: "prod-8",
    accessId: "1008",
    sku: "LGT-SMD-30W",
    barcode: "896300330012",
    name: "Philips 30W High Lumen LED Bulb E27",
    nameUrdu: "",
    category: "Lighting & LEDs",
    categoryUrdu: "",
    brand: "Philips",
    unit: "Pcs",
    quantity: 28,
    minStockAlert: 8,
    costPrice: 780,
    salePrice: 990,
    location: "Display Rack 1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "3000lm commercial lighting"
  },
  {
    id: "prod-9",
    accessId: "1009",
    sku: "LGT-FLD-100W",
    barcode: "896300310023",
    name: "Crown IP66 Waterproof 100W Outdoor LED Flood Light",
    nameUrdu: "",
    category: "Lighting & LEDs",
    categoryUrdu: "",
    brand: "Crown",
    unit: "Pcs",
    quantity: 6,
    minStockAlert: 3,
    costPrice: 2400,
    salePrice: 3200,
    location: "Shelf C-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Suitable for gardens and billboards"
  },
  {
    id: "prod-10",
    accessId: "1010",
    sku: "SWT-ORA-8GANG",
    barcode: "896400408011",
    name: "Orange Deluxe 8-Gang Switch Plate Complete",
    nameUrdu: "",
    category: "Switch & Sockets",
    categoryUrdu: "",
    brand: "Orange Electric",
    unit: "Pcs",
    quantity: 32,
    minStockAlert: 10,
    costPrice: 850,
    salePrice: 1150,
    location: "Shelf D-2",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Matte White Finish with silver line"
  },
  {
    id: "prod-11",
    accessId: "1011",
    sku: "SWT-ORA-UNIV",
    barcode: "896400413009",
    name: "Clipsal Style 13A Universal Multi Socket with Switch",
    nameUrdu: "",
    category: "Switch & Sockets",
    categoryUrdu: "",
    brand: "Clipsal",
    unit: "Pcs",
    quantity: 48,
    minStockAlert: 15,
    costPrice: 320,
    salePrice: 460,
    location: "Shelf D-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Supports UK, US, Euro 2-pin & 3-pin"
  },
  {
    id: "prod-12",
    accessId: "1012",
    sku: "FAN-ROY-56DLX",
    barcode: "896500556018",
    name: "Royal Fans Deluxe 56-Inch Ceiling Fan (Copper)",
    nameUrdu: "",
    category: "Fans & Motors",
    categoryUrdu: "",
    brand: "Royal Fans",
    unit: "Pcs",
    quantity: 14,
    minStockAlert: 5,
    costPrice: 8900,
    salePrice: 10500,
    location: "Fan Storage Bay 1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Energy saver inverter model with remote"
  },
  {
    id: "prod-13",
    accessId: "1013",
    sku: "FAN-PAK-EXH12",
    barcode: "896500512022",
    name: "Pak Fan 12-Inch Plastic Kitchen Exhaust Fan",
    nameUrdu: "",
    category: "Fans & Motors",
    categoryUrdu: "",
    brand: "Pak Fan",
    unit: "Pcs",
    quantity: 9,
    minStockAlert: 4,
    costPrice: 2800,
    salePrice: 3450,
    location: "Fan Storage Bay 2",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Louver back shutter automatic"
  },
  {
    id: "prod-14",
    accessId: "1014",
    sku: "PVC-PIP-34IN",
    barcode: "896600634015",
    name: "Popular 3/4-Inch Rigid Electric PVC Conduit Pipe (10ft)",
    nameUrdu: "",
    category: "Conduit & PVC",
    categoryUrdu: "",
    brand: "Popular Pipes",
    unit: "Pcs (10ft)",
    quantity: 180,
    minStockAlert: 50,
    costPrice: 110,
    salePrice: 145,
    location: "Pipe Yard Yard-A",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Fire retardant grade"
  },
  {
    id: "prod-15",
    accessId: "1015",
    sku: "PVC-ELB-34IN",
    barcode: "896600634039",
    name: "PVC Bend Elbow 3/4-Inch (Pack of 50)",
    nameUrdu: "",
    category: "Conduit & PVC",
    categoryUrdu: "",
    brand: "Popular",
    unit: "Pack (50pcs)",
    quantity: 25,
    minStockAlert: 6,
    costPrice: 450,
    salePrice: 650,
    location: "Shelf E-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Smooth inner bore for easy wire pulling"
  },
  {
    id: "prod-16",
    accessId: "1016",
    sku: "ACC-TAP-OSK10",
    barcode: "896700710017",
    name: "Osaka PVC Insulation Electric Tape (Box of 10 Rolls)",
    nameUrdu: "",
    category: "Tools & Tape",
    categoryUrdu: "",
    brand: "Osaka",
    unit: "Box (10pcs)",
    quantity: 40,
    minStockAlert: 10,
    costPrice: 380,
    salePrice: 520,
    location: "Counter Box 1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Assorted colors: Black, Red, Yellow, Blue"
  },
  {
    id: "prod-17",
    accessId: "1017",
    sku: "TLS-TST-DIGI",
    barcode: "896700720023",
    name: "Ingco Digital AC Voltage Tester Pen 12V-1000V",
    nameUrdu: "",
    category: "Tools & Tape",
    categoryUrdu: "",
    brand: "Ingco",
    unit: "Pcs",
    quantity: 16,
    minStockAlert: 5,
    costPrice: 650,
    salePrice: 900,
    location: "Tool Cabinet T-1",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "Non-contact with LED flash indicator"
  },
  {
    id: "prod-18",
    accessId: "1018",
    sku: "MOT-CAP-45UF",
    barcode: "896800845014",
    name: "Amber 45uF Motor Running Capacitor (Water Pump)",
    nameUrdu: "",
    category: "Fans & Motors",
    categoryUrdu: "",
    brand: "Amber",
    unit: "Pcs",
    quantity: 22,
    minStockAlert: 8,
    costPrice: 420,
    salePrice: 600,
    location: "Shelf F-2",
    lastSyncedAt: new Date().toISOString(),
    syncStatus: "synced",
    notes: "450V AC 50/60Hz explosion-proof"
  }
];

// Initial customers (Electricians, Contractors, Walk-in)
const INITIAL_CUSTOMERS = [
  {
    id: "cust-1",
    name: "Ustad Rasheed Electrician",
    nameUrdu: "",
    phone: "0300-8451920",
    type: "electrician",
    totalPurchases: 148500,
    balanceDue: 24500,
    lastPaymentDate: "2026-10-28"
  },
  {
    id: "cust-2",
    name: "Malik Tariq (Al-Rehman Builders)",
    nameUrdu: "",
    phone: "0321-4920193",
    type: "contractor",
    totalPurchases: 320000,
    balanceDue: 45000,
    lastPaymentDate: "2026-10-25"
  },
  {
    id: "cust-3",
    name: "Babar Ali Electric Works",
    nameUrdu: "",
    phone: "0333-6712094",
    type: "electrician",
    totalPurchases: 86400,
    balanceDue: 6200,
    lastPaymentDate: "2026-11-01"
  },
  {
    id: "cust-4",
    name: "Cash Counter (Walk-in Customers)",
    nameUrdu: "",
    phone: "N/A",
    type: "retail_customer",
    totalPurchases: 540000,
    balanceDue: 0,
    lastPaymentDate: "2026-11-02"
  }
];

// Seed sales
const INITIAL_SALES = [
  {
    id: "sale-101",
    invoiceNumber: "INV-2026-1001",
    customerName: "Ustad Rasheed Electrician",
    customerPhone: "0300-8451920",
    paymentType: "credit_khata",
    items: [
      {
        productId: "prod-1",
        name: "Pakistan Cables 7/.029 Copper Single Core (90m)",
        nameUrdu: "",
        sku: "CBL-PAK-7029",
        unit: "Coil (90m)",
        quantity: 2,
        unitPrice: 9400,
        costPrice: 8200,
        total: 18800
      },
      {
        productId: "prod-10",
        name: "Orange Deluxe 8-Gang Switch Plate Complete",
        nameUrdu: "",
        sku: "SWT-ORA-8GANG",
        unit: "Pcs",
        quantity: 3,
        unitPrice: 1150,
        costPrice: 850,
        total: 3450
      }
    ],
    subtotal: 22250,
    discount: 450,
    tax: 0,
    totalAmount: 21800,
    amountPaid: 5000,
    balanceDue: 16800,
    profit: 3000,
    date: new Date(Date.now() - 3600000 * 4).toISOString(),
    cashier: "Hafiz Bilal (Store Manager)",
    notes: "Site: Gulberg Phase 2 Plaza wiring",
    syncedToAccess: true
  },
  {
    id: "sale-102",
    invoiceNumber: "INV-2026-1002",
    customerName: "Walk-in Cash Customer",
    customerPhone: "0312-9988776",
    paymentType: "cash",
    items: [
      {
        productId: "prod-7",
        name: "Osaka 12W LED Bulb (Cool Day Light)",
        nameUrdu: "",
        sku: "LGT-SMD-12W",
        unit: "Pcs",
        quantity: 5,
        unitPrice: 320,
        costPrice: 230,
        total: 1600
      },
      {
        productId: "prod-16",
        name: "Osaka PVC Insulation Electric Tape",
        nameUrdu: "",
        sku: "ACC-TAP-OSK10",
        unit: "Box (10pcs)",
        quantity: 1,
        unitPrice: 520,
        costPrice: 380,
        total: 520
      }
    ],
    subtotal: 2120,
    discount: 20,
    tax: 0,
    totalAmount: 2100,
    amountPaid: 2100,
    balanceDue: 0,
    profit: 570,
    date: new Date(Date.now() - 3600000 * 2).toISOString(),
    cashier: "Hafiz Bilal (Store Manager)",
    notes: "Counter sale",
    syncedToAccess: true
  }
];

// Initial seed suppliers / companies (Party Payables - Vendors & Manufacturers)
const INITIAL_SUPPLIERS = [
  {
    id: "sup-1",
    name: "Pakistan Cables Limited (Factory Depot)",
    nameUrdu: "",
    phone: "042-35871234",
    contactPerson: "Mr. Tariq Mehmood (Sales Manager)",
    category: "Cables & Wires",
    totalPurchases: 450000,
    amountPaid: 360000,
    balancePayable: 90000, // Party Payable
    lastPaymentDate: "2026-10-29",
    status: "active"
  },
  {
    id: "sup-2",
    name: "Schneider Electric / Chint Distribution",
    nameUrdu: "",
    phone: "0321-8899776",
    contactPerson: "Haji Zahid (Main Electric Market)",
    category: "Circuit Breakers",
    totalPurchases: 280000,
    amountPaid: 215000,
    balancePayable: 65000, // Party Payable
    lastPaymentDate: "2026-10-26",
    status: "active"
  },
  {
    id: "sup-3",
    name: "Royal & Pak Fan Regional Agency",
    nameUrdu: "",
    phone: "053-3521990",
    contactPerson: "Sheikh Imran",
    category: "Fans & Motors",
    totalPurchases: 340000,
    amountPaid: 295000,
    balancePayable: 45000, // Party Payable
    lastPaymentDate: "2026-10-31",
    status: "active"
  },
  {
    id: "sup-4",
    name: "Popular PVC Pipes & Fittings Agency",
    nameUrdu: "",
    phone: "0300-5544332",
    contactPerson: "Mian Arshad",
    category: "Conduit & PVC",
    totalPurchases: 185000,
    amountPaid: 155000,
    balancePayable: 30000, // Party Payable
    lastPaymentDate: "2026-10-24",
    status: "active"
  },
  {
    id: "sup-5",
    name: "Osaka Lighting & SMD Importers",
    nameUrdu: "",
    phone: "042-37651122",
    contactPerson: "Kashif Butt",
    category: "Lighting & LEDs",
    totalPurchases: 220000,
    amountPaid: 195000,
    balancePayable: 25000, // Party Payable
    lastPaymentDate: "2026-11-01",
    status: "active"
  }
];

// Seed Purchases (Maal Khareed / Purchase Bills)
const INITIAL_PURCHASES = [
  {
    id: "pur-1",
    billNumber: "PB-2026-881",
    supplierName: "Pakistan Cables Limited (Factory Depot)",
    date: new Date(Date.now() - 3600000 * 48).toISOString(),
    totalAmount: 164000,
    amountPaid: 100000,
    balancePayable: 64000,
    itemsCount: 3,
    notes: "Delivery of 7/.029 & 3/.029 coils batch"
  },
  {
    id: "pur-2",
    billNumber: "PB-2026-882",
    supplierName: "Schneider Electric / Chint Distribution",
    date: new Date(Date.now() - 3600000 * 24).toISOString(),
    totalAmount: 85000,
    amountPaid: 50000,
    balancePayable: 35000,
    itemsCount: 4,
    notes: "16A, 32A and 63A DP circuit breakers stock"
  },
  {
    id: "pur-3",
    billNumber: "PB-2026-883",
    supplierName: "Osaka Lighting & SMD Importers",
    date: new Date(Date.now() - 3600000 * 6).toISOString(),
    totalAmount: 48000,
    amountPaid: 48000,
    balancePayable: 0,
    itemsCount: 2,
    notes: "Osaka 12W LED Bulbs & Insulation Tape cartons"
  }
];

const INITIAL_SYNC_LOGS = [
  {
    id: "sync-1",
    timestamp: new Date(Date.now() - 3600000 * 1).toISOString(),
    source: "ms_access_file",
    recordsProcessed: 18,
    recordsAdded: 0,
    recordsUpdated: 18,
    status: "success",
    details: "MS Access Database 'ElectricStoreDB.accdb' successfully mapped and synchronized 18 product lines."
  }
];

// Supabase-backed application state. The server-only service role key never reaches the browser.
let cachedData: any = null;
let storeReady: Promise<void> | null = null;
let persistenceQueue: Promise<void> = Promise.resolve();
let dataRevision = 0;
let lastCloudRefreshAt = 0;
let cloudRefreshPromise: Promise<void> | null = null;
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const STATE_TABLE = 'synced_records';
const APP_STATE_TABLE_NAME = '__al_haseeb_app_state__';
const WEB_DEVICE_ID = 'ALHASEEB_WEB';

function createDefaultData() {
  return {
    products: INITIAL_PRODUCTS, sales: INITIAL_SALES, customers: INITIAL_CUSTOMERS,
    suppliers: INITIAL_SUPPLIERS, purchases: INITIAL_PURCHASES, syncLogs: INITIAL_SYNC_LOGS,
    users: [] as any[], orders: [] as any[],
    storeConfig: {
      shopName: "Al Haseeb Electric Store", shopNameUrdu: "Al Haseeb Electric Store",
      tagline: "Wholesale & Retail Distributors of Cables, Switchgear & Appliances",
      address: "Main Electric Market, Circular Road, Lahore",
      phone: "+92 300 8451920 / +92 42 37654321", proprietor: "Muhammad Rizwan Cheema",
      currency: "PKR", currencySymbol: "Rs.", accessDbFileName: "ElectricStore_Inventory.accdb",
      autoSyncIntervalSeconds: 30, autoSyncEnabled: true,
      supabase: { projectUrl: "", publishableKey: "", status: "disconnected" }
    }
  };
}

function normalizeData(data: any) {
  const fallback = createDefaultData();
  const merged = { ...fallback, ...(data || {}) };
  if (!merged.suppliers) merged.suppliers = INITIAL_SUPPLIERS;
  if (!merged.purchases) merged.purchases = INITIAL_PURCHASES;
  if (!Array.isArray(merged.users)) merged.users = [];
  if (!Array.isArray(merged.orders)) merged.orders = [];
  if (!Array.isArray(merged.revokedSessions)) merged.revokedSessions = [];
  if (!Array.isArray(merged.issuedSessions)) merged.issuedSessions = [];
  return merged;
}

async function supabaseRequest(path: string, init: RequestInit = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });
  if (!response.ok) throw new Error(`Supabase request failed (${response.status}): ${await response.text()}`);
  return response;
}

function hashRecord(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

async function readSyncedRecords(tableName: string, extraParams = ''): Promise<any[]> {
  const suffix = extraParams ? `&${extraParams}` : '';
  const response = await supabaseRequest(
    `${STATE_TABLE}?table_name=eq.${encodeURIComponent(tableName)}&deleted=eq.false&select=record_key,data,row_hash,device_id,updated_at${suffix}`
  );
  return await response.json() as any[];
}

async function upsertSyncedRecords(rows: any[]): Promise<void> {
  if (!rows.length) return;
  await supabaseRequest(`${STATE_TABLE}?on_conflict=table_name,record_key`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  });
}

function accessProductsToApp(proRows: any[], stockRows: any[], existing: any[]) {
  if (!proRows.length) return existing;
  const stockByCode = new Map<string, number>();
  for (const row of stockRows) {
    const code = String(row.data?.Pro_Code ?? '');
    stockByCode.set(code, (stockByCode.get(code) || 0) + Number(row.data?.Total_Qty || 0));
  }
  const existingByAccessId = new Map(existing.map((p: any) => [String(p.accessId || ''), p]));
  const mapped = proRows.filter((r: any) => !r.deleted).map((r: any) => {
    const raw = r.data || {};
    const code = String(raw.Pro_Code ?? r.record_key);
    const previous: any = existingByAccessId.get(code) || {};
    return {
      ...previous,
      id: previous.id || `access-pro-${code}`,
      accessId: code,
      sku: raw.Barcode || previous.sku || code,
      barcode: raw.Barcode || previous.barcode || '',
      name: raw.Pro_Name || previous.name || `Product ${code}`,
      category: raw.Type || previous.category || 'Other',
      minStockAlert: Number(raw.Re_Order ?? previous.minStockAlert ?? 0),
      brand: raw.Company || previous.brand || '',
      unit: raw.Packing ? String(raw.Packing) : (previous.unit || 'Pcs'),
      quantity: stockByCode.get(code) ?? Number(previous.quantity || 0),
      costPrice: Number(raw.Purchase ?? previous.costPrice ?? 0),
      salePrice: Number(raw.Sale ?? previous.salePrice ?? 0),
      lastSyncedAt: r.updated_at || previous.lastSyncedAt || new Date().toISOString(),
      syncStatus: 'synced'
    };
  });
  const mappedCodes = new Set(mapped.map((p: any) => String(p.accessId || '')));
  const appOnlyProducts = existing.filter((p: any) => !p.accessId || !mappedCodes.has(String(p.accessId)));
  return [...mapped, ...appOnlyProducts];
}

// Pushes web-side product edits to the Pro/Stock mirror rows the PC agent applies to Access.
// Only products the web actually modified (syncStatus === 'local_modified') are pushed, and only
// when something differs - otherwise every login/logout would rewrite the whole catalogue from a
// possibly stale cache and overwrite changes made in Access. `force` re-pushes every mapped product.
async function syncEditableProductsToAccess(data: any, force = false) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !Array.isArray(data.products)) return;
  // Keep the Access schema intact: only update existing Pro_Code records and
  // existing Stock rows. AutoNumber stock rows are created by Access itself.
  const [proRows, stockRows] = await Promise.all([
    readSyncedRecords('Pro'),
    readSyncedRecords('Stock')
  ]);
  const proByCode = new Map(proRows.map((r: any) => [String(r.record_key), r.data || {}]));
  const stockByCode = new Map<string, any[]>();
  for (const row of stockRows) {
    const code = String(row.data?.Pro_Code ?? '');
    const group = stockByCode.get(code) || [];
    group.push(row);
    stockByCode.set(code, group);
  }
  const updates: any[] = [];
  const handled: any[] = [];
  for (const product of data.products) {
    const code = String(product.accessId || '');
    if (!code || !proByCode.has(code)) continue;
    if (!force && product.syncStatus !== 'local_modified') continue;
    handled.push(product);
    const oldPro = proByCode.get(code) || {};
    const nextPro = {
      ...oldPro,
      Pro_Code: Number(code),
      Pro_Name: product.name ?? oldPro.Pro_Name,
      Type: product.category ?? oldPro.Type,
      Re_Order: Number(product.minStockAlert ?? oldPro.Re_Order ?? 0),
      Company: product.brand ?? oldPro.Company,
      Sale: Number(product.salePrice ?? oldPro.Sale ?? 0),
      Purchase: Number(product.costPrice ?? oldPro.Purchase ?? 0),
      Barcode: product.barcode || product.sku || oldPro.Barcode || ''
    };
    if (force || hashRecord(nextPro) !== hashRecord(oldPro)) {
      updates.push({
        table_name: 'Pro', record_key: code, data: nextPro,
        row_hash: hashRecord(nextPro), device_id: WEB_DEVICE_ID, deleted: false
      });
    }
    const existingStock = stockByCode.get(code) || [];
    const currentTotal = existingStock.reduce((a: number, r: any) => a + Number(r.data?.Total_Qty || 0), 0);
    if (existingStock.length && (force || currentTotal !== Number(product.quantity || 0))) {
      existingStock.forEach((stock, index) => {
        const nextStock = {
          ...stock.data,
          Total_Qty: index === 0 ? Number(product.quantity || 0) : 0
        };
        updates.push({
          table_name: 'Stock', record_key: String(stock.record_key), data: nextStock,
          row_hash: hashRecord(nextStock), device_id: WEB_DEVICE_ID, deleted: false
        });
      });
    }
  }
  if (updates.length) await upsertSyncedRecords(updates);
  for (const product of handled) product.syncStatus = 'synced';
}

async function initializeStore() {
  if (cachedData) return;
  if (process.env.NODE_ENV === 'production' && (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || SESSION_SECRET.length < 32)) {
    throw new Error('Production requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SESSION_SECRET (32+ characters).');
  }
  if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
    const rows = await readSyncedRecords(APP_STATE_TABLE_NAME, 'record_key=eq.1');
    if (rows.length) {
      cachedData = normalizeData(rows[0].data?.payload || rows[0].data || {});
    } else {
      let seed = createDefaultData();
      // Backward-compatible one-time migration from the earlier app_state schema.
      try {
        const legacy = await supabaseRequest('app_state?id=eq.1&select=payload');
        const legacyRows = await legacy.json() as Array<{ payload: any }>;
        if (legacyRows.length) seed = normalizeData(legacyRows[0].payload);
        else if (fs.existsSync(DATA_FILE)) seed = normalizeData(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
      } catch (error) {
        try {
          if (fs.existsSync(DATA_FILE)) seed = normalizeData(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
        } catch (fileError) { console.warn('Could not read legacy data_store.json; using starter data.', fileError); }
        console.info('No readable legacy app_state table; bootstrapping from local seed if available.', error);
      }
      cachedData = seed;
      const payload = { payload: cachedData };
      await upsertSyncedRecords([{
        table_name: APP_STATE_TABLE_NAME,
        record_key: '1',
        data: payload,
        row_hash: hashRecord(payload),
        device_id: WEB_DEVICE_ID,
        deleted: false
      }]);
      console.log('Initialized app state in synced_records.');
    }

    // Access product master and stock are mirrored by the PC sync agent.
    // Merge them into the web inventory while preserving app-only metadata.
    const [proRows, stockRows] = await Promise.all([
      readSyncedRecords('Pro'),
      readSyncedRecords('Stock')
    ]);
    const accessProducts = accessProductsToApp(proRows, stockRows, cachedData.products || []);
    if (accessProducts.length) cachedData.products = accessProducts;
    lastCloudRefreshAt = Date.now();
    return;
  }
  try {
    if (fs.existsSync(DATA_FILE)) cachedData = normalizeData(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  } catch (error) { console.error('Error reading local data store:', error); }
  if (!cachedData) cachedData = createDefaultData();
}

function loadData() {
  if (!cachedData) throw new Error('Application database has not initialized.');
  return cachedData;
}

function saveData(data: any) {
  cachedData = data;
  dataRevision += 1;
  if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
    const payload = { payload: data };
    const row = {
      table_name: APP_STATE_TABLE_NAME,
      record_key: '1',
      data: payload,
      row_hash: hashRecord(payload),
      device_id: WEB_DEVICE_ID,
      deleted: false
    };
    persistenceQueue = persistenceQueue.then(async () => {
      await upsertSyncedRecords([row]);
      await syncEditableProductsToAccess(data);
    }).catch((error) => console.error('Supabase persistence/sync failed:', error));
  } else if (process.env.NODE_ENV !== 'production') {
    try { fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8'); }
    catch (error) { console.error('Error saving local data store:', error); }
  }
}

async function refreshCloudStateIfStale() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || Date.now() - lastCloudRefreshAt < 15000) return;
  if (cloudRefreshPromise) return cloudRefreshPromise;
  cloudRefreshPromise = (async () => {
    await persistenceQueue;
    const revisionAtStart = dataRevision;
    const [stateRows, proRows, stockRows] = await Promise.all([
      readSyncedRecords(APP_STATE_TABLE_NAME, 'record_key=eq.1'),
      readSyncedRecords('Pro'),
      readSyncedRecords('Stock')
    ]);
    if (revisionAtStart !== dataRevision) return;
    if (stateRows.length) cachedData = normalizeData(stateRows[0].data?.payload || stateRows[0].data || cachedData || {});
    if (cachedData) {
      const accessProducts = accessProductsToApp(proRows, stockRows, cachedData.products || []);
      if (accessProducts.length) cachedData.products = accessProducts;
    }
    lastCloudRefreshAt = Date.now();
  })().catch((error) => {
    console.warn('Supabase refresh check failed; continuing with cached data:', error);
    lastCloudRefreshAt = Date.now();
  }).finally(() => {
    cloudRefreshPromise = null;
  });
  return cloudRefreshPromise;
}

// Initialize once per serverless instance before any API handler reads application data.
app.use(async (_req, res, next) => {
  try {
    if (!storeReady) storeReady = initializeStore();
    await storeReady;
    await refreshCloudStateIfStale();
    // Ensure queued Supabase writes finish before the serverless response completes.
    const originalEnd = res.end.bind(res);
    (res as any).end = (...args: any[]) => {
      persistenceQueue.then(() => originalEnd(...args)).catch(() => originalEnd(...args));
      return res;
    };
    next();
  } catch (error: any) {
    console.error('Database initialization failed:', error);
    res.status(503).json({ success: false, message: 'Database unavailable. Check Supabase environment variables and run supabase/schema.sql.', detail: process.env.NODE_ENV === 'production' ? undefined : error.message });
  }
});

// Read-only connection status: credentials remain exclusively in server environment variables.
app.get('/api/supabase/status', requireAuth, requireAdmin, async (_req, res) => {
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return res.status(503).json({ success: true, connected: false, message: 'Supabase environment variables are missing in Vercel.' });
    }
    // A successful query verifies both credentials and the required synced_records table.
    await supabaseRequest(`${STATE_TABLE}?table_name=eq.${encodeURIComponent(APP_STATE_TABLE_NAME)}&record_key=eq.1&select=record_key`);
    return res.json({ success: true, connected: true, message: 'Supabase is connected and the application database is responding.' });
  } catch (error: any) {
    console.error('Supabase status check failed:', error);
    return res.status(503).json({ success: true, connected: false, message: 'Supabase is configured but the database check failed. Verify schema.sql and the Vercel environment variables.' });
  }
});

// Auth & Authorization Middleware
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  let token = '';
  let usedCookieOnly = false;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      usedCookieOnly = true;
    }
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
  }

  // CSRF check for cookie-only mutations
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (usedCookieOnly && isMutation) {
    const requestedWith = String(req.headers['x-requested-with'] || '');
    const origin = String(req.headers.origin || '');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const originAllowed = isOriginAllowed(origin, host);
    if (requestedWith !== 'XMLHttpRequest' && !originAllowed) {
      return res.status(403).json({ success: false, message: 'Cross-site request blocked.' });
    }
  }

  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Session expired or invalid. Please log in again.' });
  }

  const data = loadData();
  if ((data.revokedSessions || []).includes(session.sessionId)) {
    return res.status(401).json({ success: false, message: 'Session has been revoked. Please log in again.' });
  }
  const user = (data.users || []).find((u: any) => u.id === session.userId);
  if (!user) {
    activeSessions.delete(session.sessionId);
    return res.status(401).json({ success: false, message: 'User account no longer exists.' });
  }
  if (!user.isActive) {
    revokeUserSessions(user.id);
    return res.status(403).json({ success: false, message: 'Account has been deactivated. Contact the store administrator.' });
  }

  req.authUser = user;
  req.sessionId = session.sessionId;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  next();
}

function requireAnyPermission(perms: Array<keyof typeof DEFAULT_ADMIN_PERMISSIONS>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.authUser.role === 'admin') {
      return next();
    }
    const userPerms = { ...DEFAULT_STAFF_PERMISSIONS, ...(req.authUser.permissions || {}) };
    const allowed = perms.some((p) => Boolean(userPerms[p]));
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'You do not have permission to access this feature.' });
    }
    next();
  };
}

// Supabase API layer: Flutter aliases, generic mirror-table API, /api/access/* domain API,
// sync diagnostics and the OpenAPI document. See server/supabaseApi.ts.
registerSupabaseApi(app, {
  requireAuth,
  requireAdmin,
  requireAnyPermission,
  supabaseRequest,
  hashRecord,
  isConfigured: () => Boolean(SUPABASE_URL && SUPABASE_SERVICE_KEY),
  webDeviceId: WEB_DEVICE_ID,
  invalidateCloudCache: () => { lastCloudRefreshAt = 0; },
  refreshCloudState: async () => { lastCloudRefreshAt = 0; await refreshCloudStateIfStale(); },
  pushProductsToAccess: async () => { await syncEditableProductsToAccess(loadData(), true); },
});

// REST API Endpoints

// 0. Authentication & User Management Endpoints
app.get('/api/auth/status', (req, res) => {
  const data = loadData();
  const hasAdmin = (data.users || []).some((u: any) => u.role === 'admin');
  const needsSetup = !ENV_ADMIN_PASSWORD && !hasAdmin;
  res.json({
    success: true,
    needsSetup,
    shopName: data.storeConfig?.shopName || 'Al Haseeb Electric Store'
  });
});

app.post('/api/auth/setup-admin', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkAuthRateLimit(ip, 'setup', 10, 15 * 60 * 1000)) {
    return res.status(429).json({ success: false, message: 'Too many setup attempts. Please try again later.' });
  }

  if (ENV_ADMIN_PASSWORD) {
    return res.status(409).json({ success: false, message: 'Administrator credentials are configured by environment policy.' });
  }

  const data = loadData();
  const existingAdmin = (data.users || []).some((u: any) => u.role === 'admin');
  if (existingAdmin) {
    return res.status(409).json({ success: false, message: 'Store Administrator is already configured. Please log in.' });
  }

  const fullName = String(req.body?.fullName || '').trim();
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');

  if (fullName.length < 2 || fullName.length > 80) {
    return res.status(400).json({ success: false, message: 'Full Name must be between 2 and 80 characters.' });
  }
  if (!isValidUsername(username)) {
    return res.status(400).json({ success: false, message: 'Username must be 3-30 characters (letters, numbers, dot, underscore, or hyphen).' });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
  }
  if ((data.users || []).some((u: any) => normalizeUsername(u.username) === username)) {
    return res.status(409).json({ success: false, message: 'Username is already taken.' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const adminUser = {
    id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    fullName,
    username,
    passwordHash,
    role: 'admin',
    isActive: true,
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS },
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString()
  };

  data.users.push(adminUser);
  saveData(data);

  const token = createSessionForUser(req, res, adminUser.id);
  return res.status(201).json({
    success: true,
    user: sanitizeUser(adminUser),
    token
  });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkAuthRateLimit(ip, 'login', 15, 15 * 60 * 1000)) {
    return res.status(429).json({ success: false, message: 'Too many login attempts. Please wait 15 minutes and try again.' });
  }

  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Please enter both username and password.' });
  }

  const data = loadData();
  let matchedUser: any = null;

  if (ENV_ADMIN_PASSWORD && username === ENV_ADMIN_USERNAME) {
    if (!constantTimeCompare(password, ENV_ADMIN_PASSWORD)) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }
    matchedUser = (data.users || []).find((u: any) => normalizeUsername(u.username) === ENV_ADMIN_USERNAME && u.role === 'admin');
    if (!matchedUser) {
      matchedUser = {
        id: `user-admin-${crypto.randomBytes(4).toString('hex')}`,
        fullName: ENV_ADMIN_FULL_NAME || data.storeConfig?.proprietor || 'Store Administrator',
        username: ENV_ADMIN_USERNAME,
        passwordHash: '',
        role: 'admin',
        isActive: true,
        permissions: { ...DEFAULT_ADMIN_PERMISSIONS },
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString()
      };
      data.users.unshift(matchedUser);
    }
  } else {
    matchedUser = (data.users || []).find((u: any) => normalizeUsername(u.username) === username);
    if (!matchedUser || !matchedUser.passwordHash) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }
    const passwordOk = await bcrypt.compare(password, matchedUser.passwordHash);
    if (!passwordOk) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }
  }

  if (!matchedUser.isActive) {
    return res.status(403).json({ success: false, message: 'Your account has been deactivated. Please contact the administrator.' });
  }

  matchedUser.lastLoginAt = new Date().toISOString();
  saveData(data);

  const token = createSessionForUser(req, res, matchedUser.id);
  return res.json({
    success: true,
    user: sanitizeUser(matchedUser),
    token
  });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const cookies = parseCookies(req);
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : (cookies[SESSION_COOKIE_NAME] || '');
  if (token) {
    const parts = token.split('.');
    if (parts.length === 4 && parts[0]) {
      activeSessions.delete(parts[0]);
      const data = loadData();
      data.revokedSessions = [...new Set([...(data.revokedSessions || []), parts[0]])].slice(-5000);
      saveData(data);
    }
  }
  clearSessionCookie(req, res);
  res.json({ success: true, message: 'Logged out successfully.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({
    success: true,
    user: sanitizeUser(req.authUser),
    token: req.authToken
  });
});

// Admin-only User Management APIs
app.get('/api/users', requireAuth, requireAdmin, (req, res) => {
  const data = loadData();
  res.json({
    success: true,
    users: (data.users || []).map(sanitizeUser)
  });
});

app.get('/api/users/check-username', requireAuth, requireAdmin, (req, res) => {
  const username = normalizeUsername(req.query.username);
  if (!username) {
    return res.json({ success: true, valid: false, available: false, message: 'Enter a username.' });
  }
  if (!isValidUsername(username)) {
    return res.json({
      success: true,
      valid: false,
      available: false,
      message: 'Use 3-30 lowercase letters, numbers, dots, underscores, or hyphens.'
    });
  }
  const data = loadData();
  const exists = (data.users || []).some((u: any) => normalizeUsername(u.username) === username);
  return res.json({
    success: true,
    valid: true,
    available: !exists,
    message: exists ? 'Username is already taken.' : 'Username is available.'
  });
});

app.post('/api/users', requireAuth, requireAdmin, async (req, res) => {
  // Admins may create either Staff or Admin accounts.
  const fullName = String(req.body?.fullName || '').trim();
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');
  const requestedRole = req.body?.role === 'admin' ? 'admin' : 'staff';

  if (fullName.length < 2 || fullName.length > 80) {
    return res.status(400).json({ success: false, message: 'Full Name must be between 2 and 80 characters.' });
  }
  if (!isValidUsername(username)) {
    return res.status(400).json({ success: false, message: 'Username must be 3-30 characters (letters, numbers, ., _, -).' });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
  }

  const data = loadData();
  const exists = (data.users || []).some((u: any) => normalizeUsername(u.username) === username);
  if (exists) {
    return res.status(409).json({ success: false, message: 'Username already exists. Please choose another username.' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const newUser = {
    id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    fullName,
    username,
    passwordHash,
    role: requestedRole,
    isActive: true,
    permissions: requestedRole === 'admin' ? { ...DEFAULT_ADMIN_PERMISSIONS } : { ...DEFAULT_STAFF_PERMISSIONS },
    createdAt: new Date().toISOString(),
    lastLoginAt: null
  };

  data.users.push(newUser);
  saveData(data);

  return res.status(201).json({
    success: true,
    message: `User "${newUser.fullName}" created successfully as ${requestedRole === 'admin' ? 'Admin' : 'Staff'}.`,
    user: sanitizeUser(newUser)
  });
});

app.put('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const data = loadData();
  const user = (data.users || []).find((u: any) => u.id === req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  if (req.body?.fullName !== undefined) {
    const fullName = String(req.body.fullName).trim();
    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({ success: false, message: 'Full Name must be between 2 and 80 characters.' });
    }
    user.fullName = fullName;
  }

  if (req.body?.role === 'admin' || req.body?.role === 'staff') {
    const nextRole = req.body.role;
    if (req.authUser?.id === user.id && nextRole !== 'admin') {
      return res.status(400).json({ success: false, message: 'You cannot remove your own administrator access.' });
    }
    if (ENV_ADMIN_PASSWORD && normalizeUsername(user.username) === ENV_ADMIN_USERNAME && nextRole !== 'admin') {
      return res.status(400).json({ success: false, message: 'The environment-managed primary administrator cannot be demoted.' });
    }
    if (user.role === 'admin' && nextRole === 'staff') {
      const activeAdmins = (data.users || []).filter((u: any) => u.role === 'admin' && u.isActive);
      if (activeAdmins.length <= 1) {
        return res.status(400).json({ success: false, message: 'At least one active administrator must remain.' });
      }
    }
    user.role = nextRole;
    if (nextRole === 'admin') user.permissions = { ...DEFAULT_ADMIN_PERMISSIONS };
  }

  if (user.role !== 'admin' && req.body?.permissions && typeof req.body.permissions === 'object') {
    const incoming = req.body.permissions;
    user.permissions = {
      viewDashboard: Boolean(incoming.viewDashboard),
      viewBills: Boolean(incoming.viewBills),
      viewStock: Boolean(incoming.viewStock),
      viewKhata: Boolean(incoming.viewKhata),
      viewLowStock: Boolean(incoming.viewLowStock),
      canSyncData: Boolean(incoming.canSyncData)
    };
  }

  saveData(data);
  res.json({ success: true, user: sanitizeUser(user), message: 'User updated successfully.' });
});

app.patch('/api/users/:id/password', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const newPassword = String(req.body?.password || '');
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }

  const data = loadData();
  const user = (data.users || []).find((u: any) => u.id === req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  if (ENV_ADMIN_PASSWORD && user.role === 'admin' && normalizeUsername(user.username) === ENV_ADMIN_USERNAME) {
    return res.status(400).json({ success: false, message: 'Environment-managed admin password cannot be changed here.' });
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  saveData(data);
  revokeUserSessions(user.id, req.sessionId);

  res.json({ success: true, message: `Password reset for ${user.fullName}.` });
});

app.patch('/api/users/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const isActive = Boolean(req.body?.isActive);
  const data = loadData();
  const user = (data.users || []).find((u: any) => u.id === req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  if (user.id === req.authUser.id && !isActive) {
    return res.status(400).json({ success: false, message: 'You cannot deactivate your own active Admin account.' });
  }
  if (user.role === 'admin' && !isActive) {
    const activeAdmins = (data.users || []).filter((u: any) => u.role === 'admin' && u.isActive);
    if (activeAdmins.length <= 1) {
      return res.status(400).json({ success: false, message: 'At least one active administrator must remain.' });
    }
  }

  user.isActive = isActive;
  saveData(data);

  if (!isActive) {
    revokeUserSessions(user.id);
  }

  res.json({
    success: true,
    user: sanitizeUser(user),
    message: `${user.fullName} is now ${isActive ? 'Active' : 'Inactive'}.`
  });
});

app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const data = loadData();
  const user = (data.users || []).find((u: any) => u.id === req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  if (user.id === req.authUser.id) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own logged-in Admin account.' });
  }
  if (ENV_ADMIN_PASSWORD && user.role === 'admin' && normalizeUsername(user.username) === ENV_ADMIN_USERNAME) {
    return res.status(400).json({ success: false, message: 'The environment-configured primary administrator cannot be deleted.' });
  }
  if (user.role === 'admin') {
    const adminCount = (data.users || []).filter((u: any) => u.role === 'admin' && u.isActive).length;
    if (adminCount <= 1) {
      return res.status(400).json({ success: false, message: 'Cannot delete the only Admin user.' });
    }
  }

  data.users = (data.users || []).filter((u: any) => u.id !== req.params.id);
  saveData(data);
  revokeUserSessions(user.id);

  res.json({ success: true, message: `User "${user.fullName}" deleted.` });
});

// Purchase Orders Management (Database Items + Manual Items, Inventory-Safe)
const VALID_ORDER_STATUSES = ['Pending', 'Approved', 'Rejected', 'Processing', 'Completed'] as const;

function generateUniqueOrderNumber(existingOrders: any[]): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePart = `${y}${m}${d}`;
  const prefix = `PO-${datePart}-`;

  let maxSeq = 0;
  const used = new Set<string>();
  for (const ord of existingOrders || []) {
    const num = String(ord?.orderNumber || '');
    used.add(num);
    if (num.startsWith(prefix)) {
      const seq = parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(4, '0')}`;
  while (used.has(candidate)) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }
  return candidate;
}

// Preview next unique Order Number
app.get('/api/orders/next-number', requireAuth, (req, res) => {
  const data = loadData();
  const orderNumber = generateUniqueOrderNumber(data.orders || []);
  res.json({ success: true, orderNumber });
});

// Fetch existing database products for Order selection (available to both Admin & Staff)
app.get('/api/orders/products', requireAuth, (req, res) => {
  const data = loadData();
  const search = String(req.query.search || '').toLowerCase().trim();
  let list = (data.products || []).map((p: any) => ({
    id: p.id,
    accessId: p.accessId,
    sku: p.sku,
    name: p.name,
    category: p.category,
    brand: p.brand,
    unit: p.unit || 'Pcs',
    quantity: Number(p.quantity) || 0,
    minStockAlert: Number(p.minStockAlert) || 0,
    location: p.location || ''
  }));

  if (search) {
    list = list.filter((p: any) =>
      p.name.toLowerCase().includes(search) ||
      (p.sku && p.sku.toLowerCase().includes(search)) ||
      (p.brand && p.brand.toLowerCase().includes(search)) ||
      (p.category && p.category.toLowerCase().includes(search))
    );
  }

  res.json({ success: true, products: list });
});

// Logged-in user's own submitted orders
app.get('/api/orders/my', requireAuth, (req: AuthedRequest, res) => {
  const data = loadData();
  const myOrders = (data.orders || [])
    .filter((o: any) => o.requestedByUserId === req.authUser.id)
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ success: true, orders: myOrders });
});

// Admin: view all submitted orders across all users
app.get('/api/orders', requireAuth, requireAdmin, (req, res) => {
  const data = loadData();
  const statusFilter = String(req.query.status || '').trim();
  let list = [...(data.orders || [])].sort(
    (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  if (statusFilter && statusFilter !== 'All') {
    list = list.filter((o: any) => o.status === statusFilter);
  }
  res.json({ success: true, orders: list });
});

// Get single order (Admin or creator only)
app.get('/api/orders/:id', requireAuth, (req: AuthedRequest, res) => {
  const data = loadData();
  const order = (data.orders || []).find((o: any) => o.id === req.params.id);
  if (!order) {
    return res.status(404).json({ success: false, message: 'Order not found.' });
  }
  if (req.authUser.role !== 'admin' && order.requestedByUserId !== req.authUser.id) {
    return res.status(403).json({ success: false, message: 'You are not authorized to view this order.' });
  }
  res.json({ success: true, order });
});

// Create / Submit Purchase Order (Admin & Staff; never alters inventory or adds manual items to products)
app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
  const rawOrderNumber = String(req.body?.orderNumber || '').trim();
  const rawItems = req.body?.items;
  const generalRemarks = String(req.body?.generalRemarks || '').trim().slice(0, 1000);

  if (!rawOrderNumber) {
    return res.status(400).json({ success: false, message: 'Order Number is required.' });
  }
  if (rawOrderNumber.length > 50) {
    return res.status(400).json({
      success: false,
      message: 'Order Number must be 50 characters or fewer.'
    });
  }
  if (!/^[A-Za-z0-9._\-\/\s]+$/.test(rawOrderNumber)) {
    return res.status(400).json({
      success: false,
      message: 'Order Number may only contain letters, numbers, spaces, hyphens, slashes, dots, or underscores.'
    });
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return res.status(400).json({ success: false, message: 'Please add at least one item to the order.' });
  }

  if (rawItems.length > 500) {
    return res.status(400).json({ success: false, message: 'Maximum 500 line items allowed per order.' });
  }

  const data = loadData();
  const duplicateOrder = (data.orders || []).find(
    (o: any) => String(o.orderNumber || '').trim().toLowerCase() === rawOrderNumber.toLowerCase()
  );
  if (duplicateOrder) {
    return res.status(409).json({
      success: false,
      message: `Order Number "${rawOrderNumber}" already exists. Please enter a unique Order Number.`
    });
  }

  const normalizedItems: any[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const item = rawItems[idx];
    const source = item?.itemSource === 'manual' ? 'manual' : item?.itemSource === 'database' ? 'database' : null;
    if (!source) {
      return res.status(400).json({ success: false, message: `Item #${idx + 1} has an invalid source.` });
    }

    const quantity = Number(item?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) {
      return res.status(400).json({ success: false, message: `Item #${idx + 1} requires a valid positive quantity.` });
    }

    const remarks = String(item?.remarks || '').trim().slice(0, 300);

    if (source === 'database') {
      const productId = String(item?.productId || '').trim();
      const dbProduct = (data.products || []).find((p: any) => p.id === productId);
      if (!dbProduct) {
        return res.status(400).json({
          success: false,
          message: `Selected database product for item #${idx + 1} was not found.`
        });
      }
      normalizedItems.push({
        id: `oi-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
        itemSource: 'database',
        productId: dbProduct.id,
        sku: dbProduct.sku || '',
        itemName: dbProduct.name,
        unit: dbProduct.unit || 'Pcs',
        quantity,
        remarks
      });
    } else {
      const itemName = String(item?.itemName || '').trim().slice(0, 200);
      if (!itemName) {
        return res.status(400).json({
          success: false,
          message: `Manual item #${idx + 1} must have an Item Name.`
        });
      }
      const unit = String(item?.unit || '').trim().slice(0, 40);
      normalizedItems.push({
        id: `oi-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
        itemSource: 'manual',
        productId: null,
        sku: '',
        itemName,
        unit,
        quantity,
        remarks
      });
    }
  }

  const nowIso = new Date().toISOString();
  const orderNumber = rawOrderNumber;
  const totalItems = normalizedItems.length;
  const totalQuantity = normalizedItems.reduce((sum, it) => sum + it.quantity, 0);

  const newOrder = {
    id: `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    orderNumber,
    orderDate: nowIso,
    requestedByUserId: req.authUser.id,
    requestedByName: req.authUser.fullName,
    requestedByUsername: req.authUser.username,
    items: normalizedItems,
    totalItems,
    totalQuantity,
    generalRemarks,
    status: 'Pending',
    approvalRemarks: '',
    approvedByName: '',
    reviewedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (!Array.isArray(data.orders)) {
    data.orders = [];
  }
  data.orders.unshift(newOrder);
  saveData(data);

  return res.status(201).json({
    success: true,
    message: `Order ${orderNumber} submitted successfully and is Pending approval.`,
    order: newOrder
  });
});

// Admin: Approve, Reject, or update Order Status & Approval Remarks
app.patch('/api/orders/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const status = String(req.body?.status || '').trim();
  if (!VALID_ORDER_STATUSES.includes(status as any)) {
    return res.status(400).json({
      success: false,
      message: `Invalid status. Allowed values: ${VALID_ORDER_STATUSES.join(', ')}`
    });
  }

  const data = loadData();
  const order = (data.orders || []).find((o: any) => o.id === req.params.id);
  if (!order) {
    return res.status(404).json({ success: false, message: 'Order not found.' });
  }

  const nowIso = new Date().toISOString();
  if (req.body?.approvalRemarks !== undefined) {
    order.approvalRemarks = String(req.body.approvalRemarks || '').trim().slice(0, 500);
  }
  order.status = status;
  order.approvedByName = req.authUser.fullName;
  order.reviewedAt = nowIso;
  order.updatedAt = nowIso;

  saveData(data);
  res.json({
    success: true,
    message: `Order ${order.orderNumber} updated to ${status}.`,
    order
  });
});

// Suppliers / Party Payables (Wholesale Vendors & Manufacturers)
app.get('/api/suppliers', requireAuth, requireAnyPermission(['viewDashboard', 'viewKhata']), (req, res) => {
  const data = loadData();
  res.json({ success: true, suppliers: data.suppliers || INITIAL_SUPPLIERS });
});

// Purchases / Maal Khareed Bills
app.get('/api/purchases', requireAuth, requireAnyPermission(['viewDashboard', 'viewKhata']), (req, res) => {
  const data = loadData();
  res.json({ success: true, purchases: data.purchases || INITIAL_PURCHASES });
});

// 1. Get Store Info & Summary
app.get('/api/store/config', requireAuth, (req: AuthedRequest, res) => {
  const data = loadData();
  const cfg = { ...data.storeConfig };
  cfg.supabase = {
    status: SUPABASE_URL && SUPABASE_SERVICE_KEY ? 'connected' : 'disconnected',
    projectUrl: '',
    publishableKey: ''
  };
  res.json({ success: true, config: cfg });
});

app.put('/api/store/config', requireAuth, requireAdmin, (req, res) => {
  const data = loadData();
  const { supabase: _ignoredClientSupabaseConfig, ...safeUpdates } = req.body || {};
  data.storeConfig = { ...data.storeConfig, ...safeUpdates };
  saveData(data);
  const config = {
    ...data.storeConfig,
    supabase: {
      status: SUPABASE_URL && SUPABASE_SERVICE_KEY ? 'connected' : 'disconnected',
      projectUrl: '',
      publishableKey: ''
    }
  };
  res.json({ success: true, config });
});



// 2. Inventory / Products
app.get('/api/inventory', requireAuth, requireAnyPermission(['viewDashboard', 'viewStock', 'viewLowStock']), (req, res) => {
  const data = loadData();
  const search = (req.query.search as string || '').toLowerCase().trim();
  const category = (req.query.category as string || '').trim();
  const filterLowStock = req.query.lowStock === 'true';

  let list = data.products;
  if (category && category !== 'All') {
    list = list.filter((p: any) => p.category === category);
  }
  if (filterLowStock) {
    list = list.filter((p: any) => p.quantity <= p.minStockAlert);
  }
  if (search) {
    list = list.filter((p: any) => 
      p.name.toLowerCase().includes(search) ||
      (p.nameUrdu && p.nameUrdu.includes(search)) ||
      p.sku.toLowerCase().includes(search) ||
      (p.barcode && p.barcode.includes(search)) ||
      p.brand.toLowerCase().includes(search) ||
      (p.accessId && p.accessId.includes(search))
    );
  }
  res.json({ success: true, count: list.length, products: list });
});

app.post('/api/inventory', requireAuth, requireAnyPermission(['viewStock']), (req, res) => {
  const data = loadData();
  const newProduct = {
    id: `prod-${Date.now()}`,
    accessId: req.body.accessId || `${1000 + data.products.length + 1}`,
    sku: req.body.sku || `SKU-${Date.now().toString().slice(-6)}`,
    barcode: req.body.barcode || `${Math.floor(100000000000 + Math.random() * 900000000000)}`,
    name: req.body.name,
    nameUrdu: req.body.nameUrdu || req.body.name,
    category: req.body.category || 'General',
    categoryUrdu: req.body.categoryUrdu || req.body.category || 'General',
    brand: req.body.brand || 'Standard',
    unit: req.body.unit || 'Pcs',
    quantity: Number(req.body.quantity) || 0,
    minStockAlert: Number(req.body.minStockAlert) || 5,
    costPrice: Number(req.body.costPrice) || 0,
    salePrice: Number(req.body.salePrice) || 0,
    location: req.body.location || 'Rack 1',
    lastSyncedAt: new Date().toISOString(),
    syncStatus: 'local_modified',
    notes: req.body.notes || ''
  };

  data.products.unshift(newProduct);
  saveData(data);
  res.json({ success: true, product: newProduct });
});

app.put('/api/inventory/:id', requireAuth, requireAnyPermission(['viewStock']), (req, res) => {
  const data = loadData();
  const id = req.params.id;
  const index = data.products.findIndex((p: any) => p.id === id || p.accessId === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  const existing = data.products[index];
  data.products[index] = {
    ...existing,
    ...req.body,
    id: existing.id,
    quantity: req.body.quantity !== undefined ? Number(req.body.quantity) : existing.quantity,
    minStockAlert: req.body.minStockAlert !== undefined ? Number(req.body.minStockAlert) : existing.minStockAlert,
    costPrice: req.body.costPrice !== undefined ? Number(req.body.costPrice) : existing.costPrice,
    salePrice: req.body.salePrice !== undefined ? Number(req.body.salePrice) : existing.salePrice,
    syncStatus: 'local_modified',
    lastSyncedAt: new Date().toISOString()
  };

  saveData(data);
  res.json({ success: true, product: data.products[index] });
});

app.delete('/api/inventory/:id', requireAuth, requireAnyPermission(['viewStock']), (req, res) => {
  const data = loadData();
  const id = req.params.id;
  const initialLen = data.products.length;
  data.products = data.products.filter((p: any) => p.id !== id && p.accessId !== id);
  if (data.products.length === initialLen) {
    return res.status(404).json({ success: false, message: 'Item not found' });
  }
  saveData(data);
  res.json({ success: true, message: 'Item deleted' });
});

// Quick Stock Adjustment (Maal Aamad / Stock In or Damage adjustment)
app.post('/api/inventory/quick-stock', requireAuth, requireAnyPermission(['viewStock']), (req, res) => {
  const { productId, changeAmount, reason, note } = req.body;
  const data = loadData();
  const product = data.products.find((p: any) => p.id === productId || p.accessId === productId);
  if (!product) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }
  const delta = Number(changeAmount);
  product.quantity = Math.max(0, product.quantity + delta);
  product.syncStatus = 'local_modified';
  product.lastSyncedAt = new Date().toISOString();

  // Log to sync history
  data.syncLogs.unshift({
    id: `adj-${Date.now()}`,
    timestamp: new Date().toISOString(),
    source: 'web_pos',
    recordsProcessed: 1,
    recordsAdded: 0,
    recordsUpdated: 1,
    status: 'success',
    details: `Stock adjustment for ${product.name}: ${delta >= 0 ? '+' + delta : delta} ${product.unit} (${reason || 'Manual Adjustment'})`
  });

  saveData(data);
  res.json({ success: true, product });
});

// 3. Sales & Billing Records
app.get('/api/sales', requireAuth, requireAnyPermission(['viewDashboard', 'viewBills']), (req, res) => {
  const data = loadData();
  res.json({ success: true, sales: data.sales });
});

app.post('/api/sales', requireAuth, requireAnyPermission(['viewBills']), (req, res) => {
  const data = loadData();
  const { items, customerName, customerPhone, paymentType, discount, tax, amountPaid, cashier, notes } = req.body;

  if (!items || !items.length) {
    return res.status(400).json({ success: false, message: 'Sale items cannot be empty' });
  }

  // Calculate totals and deduct stock
  let subtotal = 0;
  let totalCost = 0;
  const processedItems = [];

  for (const item of items) {
    const product = data.products.find((p: any) => p.id === item.productId || p.accessId === item.productId);
    const qty = Number(item.quantity) || 1;
    const unitPrice = Number(item.unitPrice) || (product ? product.salePrice : 0);
    const itemCost = product ? product.costPrice : 0;
    const lineTotal = qty * unitPrice;

    subtotal += lineTotal;
    totalCost += qty * itemCost;

    if (product) {
      // Deduct inventory in real time
      product.quantity = Math.max(0, product.quantity - qty);
      product.syncStatus = 'local_modified';
      product.lastSyncedAt = new Date().toISOString();
    }

    processedItems.push({
      productId: item.productId,
      name: item.name || (product ? product.name : 'Unknown Item'),
      nameUrdu: item.nameUrdu || (product ? product.nameUrdu : ''),
      sku: item.sku || (product ? product.sku : ''),
      unit: item.unit || (product ? product.unit : 'Pcs'),
      quantity: qty,
      unitPrice,
      costPrice: itemCost,
      total: lineTotal
    });
  }

  const discountNum = Number(discount) || 0;
  const taxNum = Number(tax) || 0;
  const totalAmount = Math.max(0, subtotal - discountNum + taxNum);
  const paidNum = amountPaid !== undefined ? Number(amountPaid) : totalAmount;
  const balanceDue = Math.max(0, totalAmount - paidNum);
  const profit = totalAmount - totalCost;

  const newSale = {
    id: `sale-${Date.now()}`,
    invoiceNumber: `INV-2026-${1000 + data.sales.length + 1}`,
    customerName: customerName || 'Walk-in Cash Customer',
    customerPhone: customerPhone || '',
    paymentType: paymentType || 'cash',
    items: processedItems,
    subtotal,
    discount: discountNum,
    tax: taxNum,
    totalAmount,
    amountPaid: paidNum,
    balanceDue,
    profit,
    date: new Date().toISOString(),
    cashier: cashier || 'Store Terminal',
    notes: notes || '',
    syncedToAccess: false
  };

  data.sales.unshift(newSale);

  // If customer has credit balance (Udhaar) and is named, update customer record
  if (customerName && customerName !== 'Walk-in Cash Customer') {
    let customer = data.customers.find((c: any) => c.name.toLowerCase() === customerName.toLowerCase() || (customerPhone && c.phone === customerPhone));
    if (customer) {
      customer.totalPurchases += totalAmount;
      customer.balanceDue += balanceDue;
      customer.lastPaymentDate = new Date().toISOString().split('T')[0];
    } else if (balanceDue > 0) {
      data.customers.push({
        id: `cust-${Date.now()}`,
        name: customerName,
        nameUrdu: customerName,
        phone: customerPhone || 'N/A',
        type: 'electrician',
        totalPurchases: totalAmount,
        balanceDue,
        lastPaymentDate: new Date().toISOString().split('T')[0]
      });
    }
  }

  saveData(data);
  res.json({ success: true, sale: newSale });
});

// 4. Customers & Khata (Credit Ledger)
app.get('/api/customers', requireAuth, requireAnyPermission(['viewDashboard', 'viewKhata']), (req, res) => {
  const data = loadData();
  res.json({ success: true, customers: data.customers });
});

app.post('/api/customers/payment', requireAuth, requireAnyPermission(['viewKhata']), (req, res) => {
  const { customerId, amount, paymentMethod, notes } = req.body;
  const data = loadData();
  const customer = data.customers.find((c: any) => c.id === customerId);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  const paymentAmount = Number(amount) || 0;
  customer.balanceDue = Math.max(0, customer.balanceDue - paymentAmount);
  customer.lastPaymentDate = new Date().toISOString().split('T')[0];

  data.syncLogs.unshift({
    id: `pay-${Date.now()}`,
    timestamp: new Date().toISOString(),
    source: 'web_pos',
    recordsProcessed: 1,
    recordsAdded: 0,
    recordsUpdated: 1,
    status: 'success',
    details: `Received payment Rs. ${paymentAmount.toLocaleString()} from ${customer.name} via ${paymentMethod || 'Cash'}. New balance: Rs. ${customer.balanceDue.toLocaleString()}`
  });

  saveData(data);
  res.json({ success: true, customer });
});

// 5. MS Access Database Integration & Real-Time Sync Engine
app.get('/api/sync/status', requireAuth, requireAnyPermission(['canSyncData']), (req, res) => {
  const data = loadData();
  const totalProducts = data.products.length;
  const lowStockCount = data.products.filter((p: any) => p.quantity <= p.minStockAlert).length;
  const outOfStockCount = data.products.filter((p: any) => p.quantity === 0).length;
  const pendingSync = data.products.filter((p: any) => p.syncStatus === 'local_modified' || p.syncStatus === 'pending').length;
  const unSyncedSales = data.sales.filter((s: any) => !s.syncedToAccess).length;
  const lastSync = data.syncLogs[0]?.timestamp || null;

  res.json({
    success: true,
    status: {
      dbFileName: data.storeConfig.accessDbFileName,
      totalProducts,
      lowStockCount,
      outOfStockCount,
      pendingSync,
      unSyncedSales,
      lastSync,
      autoSyncEnabled: data.storeConfig.autoSyncEnabled,
      autoSyncIntervalSeconds: data.storeConfig.autoSyncIntervalSeconds,
      recentLogs: data.syncLogs.slice(0, 10)
    }
  });
});

// MS Access Sync API: Accepts batch records from user's MS Access database (or local ODBC sync agent)
app.post('/api/sync/access-db', requireAuth, requireAnyPermission(['canSyncData']), (req, res) => {
  const data = loadData();
  const { records, sourceFileName, overwriteMode } = req.body;

  if (!records || !Array.isArray(records)) {
    return res.status(400).json({ success: false, message: 'Expected array of records from MS Access database' });
  }

  let addedCount = 0;
  let updatedCount = 0;
  let conflictCount = 0;

  for (const raw of records) {
    // Normalize field names that frequently exist in MS Access tables:
    // ID, Item_ID, ItemCode, SKU, ItemName, Description, NameUrdu, CatName, Qty, CostPrice, SalePrice, Rack, etc.
    const accessId = String(raw.accessId || raw.Item_ID || raw.ItemID || raw.ID || raw.id || raw.Code || '').trim();
    const sku = String(raw.sku || raw.SKU || raw.ItemCode || raw.Code || (accessId ? `ACC-${accessId}` : `SKU-${Date.now()}`)).trim();
    const barcode = String(raw.barcode || raw.Barcode || raw.UPC || raw.EAN || '');
    const name = String(raw.name || raw.ItemName || raw.Item_Name || raw.Description || raw.Title || 'Unnamed Electrical Item').trim();
    const nameUrdu = String(raw.nameUrdu || raw.NameUrdu || raw.UrduTitle || name);
    const category = String(raw.category || raw.Category || raw.CatName || raw.Department || 'Cables & Accessories').trim();
    const brand = String(raw.brand || raw.Brand || raw.Manufacturer || raw.Make || 'Standard').trim();
    const unit = String(raw.unit || raw.Unit || raw.PackUnit || raw.UOM || 'Pcs').trim();
    const quantity = Math.max(0, Number(raw.quantity ?? raw.Qty ?? raw.StockQty ?? raw.CurrentStock ?? 0));
    const minStockAlert = Number(raw.minStockAlert ?? raw.MinStock ?? raw.ReorderLevel ?? raw.AlertQty ?? 5);
    const costPrice = Number(raw.costPrice ?? raw.CostPrice ?? raw.PurchasePrice ?? raw.BuyPrice ?? 0);
    const salePrice = Number(raw.salePrice ?? raw.SalePrice ?? raw.SellingPrice ?? raw.RetailPrice ?? costPrice * 1.2);
    const location = String(raw.location || raw.Rack || raw.Shelf || raw.RackNo || 'Shelf 1');

    // Find if already exists in store by accessId, SKU, or name
    const matchIndex = data.products.findIndex((p: any) => 
      (accessId && p.accessId === accessId) || 
      (sku && p.sku.toLowerCase() === sku.toLowerCase()) ||
      p.name.toLowerCase() === name.toLowerCase()
    );

    if (matchIndex >= 0) {
      // Update existing record
      const existing = data.products[matchIndex];
      data.products[matchIndex] = {
        ...existing,
        accessId: accessId || existing.accessId,
        sku: sku || existing.sku,
        barcode: barcode || existing.barcode,
        name: name || existing.name,
        nameUrdu: nameUrdu || existing.nameUrdu,
        category: category || existing.category,
        brand: brand || existing.brand,
        unit: unit || existing.unit,
        quantity: quantity,
        minStockAlert: minStockAlert || existing.minStockAlert,
        costPrice: costPrice || existing.costPrice,
        salePrice: salePrice || existing.salePrice,
        location: location || existing.location,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'synced'
      };
      updatedCount++;
    } else {
      // Insert new product
      data.products.push({
        id: `prod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        accessId: accessId || `${1000 + data.products.length + 1}`,
        sku,
        barcode: barcode || `${Math.floor(100000000000 + Math.random() * 900000000000)}`,
        name,
        nameUrdu,
        category,
        categoryUrdu: category,
        brand,
        unit,
        quantity,
        minStockAlert,
        costPrice,
        salePrice,
        location,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'synced',
        notes: raw.notes || 'Imported from MS Access Database'
      });
      addedCount++;
    }
  }

  // Mark pending sales as synced
  data.sales.forEach((s: any) => { s.syncedToAccess = true; });

  const logEntry = {
    id: `sync-${Date.now()}`,
    timestamp: new Date().toISOString(),
    source: (sourceFileName ? 'ms_access_file' : 'realtime_agent') as 'ms_access_file' | 'realtime_agent',
    recordsProcessed: records.length,
    recordsAdded: addedCount,
    recordsUpdated: updatedCount,
    status: 'success' as const,
    details: `Synced ${records.length} items from MS Access (${addedCount} added, ${updatedCount} updated). Live store inventory reconciled.`
  };

  data.syncLogs.unshift(logEntry);
  saveData(data);

  res.json({
    success: true,
    addedCount,
    updatedCount,
    totalInventory: data.products.length,
    log: logEntry
  });
});

// Export Current Inventory & Sales back to MS Access SQL / CSV format
app.get('/api/sync/export-access', requireAuth, requireAnyPermission(['canSyncData']), (req, res) => {
  const format = req.query.format || 'csv';
  const data = loadData();

  if (format === 'sql') {
    // Generate MS Access SQL Create Table & Insert statements
    let sql = `-- MS Access SQL Script for Al Haseeb Electric Store\n`;
    sql += `-- Generated on ${new Date().toISOString()}\n\n`;
    sql += `CREATE TABLE ElectricInventory (\n`;
    sql += `  ItemID AUTOINCREMENT PRIMARY KEY,\n`;
    sql += `  AccessID VARCHAR(50),\n`;
    sql += `  SKU VARCHAR(50),\n`;
    sql += `  ItemName VARCHAR(255),\n`;
    sql += `  Category VARCHAR(100),\n`;
    sql += `  Brand VARCHAR(100),\n`;
    sql += `  Unit VARCHAR(50),\n`;
    sql += `  Quantity INT,\n`;
    sql += `  MinStockAlert INT,\n`;
    sql += `  CostPrice CURRENCY,\n`;
    sql += `  SalePrice CURRENCY,\n`;
    sql += `  ShelfLocation VARCHAR(50),\n`;
    sql += `  LastSynced DATETIME\n`;
    sql += `);\n\n`;

    for (const p of data.products) {
      const esc = (s: string) => (s || '').replace(/'/g, "''");
      sql += `INSERT INTO ElectricInventory (AccessID, SKU, ItemName, Category, Brand, Unit, Quantity, MinStockAlert, CostPrice, SalePrice, ShelfLocation, LastSynced) VALUES ('${esc(p.accessId)}', '${esc(p.sku)}', '${esc(p.name)}', '${esc(p.category)}', '${esc(p.brand)}', '${esc(p.unit)}', ${p.quantity}, ${p.minStockAlert}, ${p.costPrice}, ${p.salePrice}, '${esc(p.location)}', NOW());\n`;
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ElectricStore_Access_Export.sql"');
    return res.send(sql);
  }

  // Default CSV format compatible with Microsoft Access "Import Text File" Wizard
  const headers = ['AccessID', 'SKU', 'Barcode', 'ItemName', 'UrduName', 'Category', 'Brand', 'Unit', 'Quantity', 'MinStockAlert', 'CostPrice', 'SalePrice', 'Location', 'LastSyncedAt'];
  const csvRows = [headers.join(',')];

  for (const p of data.products) {
    const sanitize = (val: any) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    csvRows.push([
      sanitize(p.accessId),
      sanitize(p.sku),
      sanitize(p.barcode),
      sanitize(p.name),
      sanitize(p.nameUrdu),
      sanitize(p.category),
      sanitize(p.brand),
      sanitize(p.unit),
      p.quantity,
      p.minStockAlert,
      p.costPrice,
      p.salePrice,
      sanitize(p.location),
      sanitize(p.lastSyncedAt)
    ].join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="AlHaseeb_Access_Inventory.csv"');
  res.send(csvRows.join('\n'));
});

// Download Windows Local MS Access Real-time Sync Agent Script (PowerShell / Python)
app.get('/api/sync/connector-script', requireAuth, requireAnyPermission(['canSyncData']), (req, res) => {
  const scriptType = req.query.type || 'powershell';
  const serverUrl = req.protocol + '://' + req.get('host');

  if (scriptType === 'python') {
    const pythonScript = `# VoltFlow MS Access Real-Time Sync Agent (Python + pyodbc)
# Run this on your Windows PC with MS Access to sync your .accdb in real-time
import time
import json
import urllib.request
import pyodbc # pip install pyodbc

DB_PATH = r"C:\\ElectricStore\\ElectricStore.accdb"
API_URL = "${serverUrl}/api/sync/access-db"
SYNC_INTERVAL_SEC = 15

print("Connecting to MS Access Database:", DB_PATH)
conn_str = f"DRIVER={'{Microsoft Access Driver (*.mdb, *.accdb)}'};DBQ={DB_PATH};"

def sync_records():
    try:
        cnxn = pyodbc.connect(conn_str)
        cursor = cnxn.cursor()
        cursor.execute("SELECT ID, ItemCode, ItemName, Category, Brand, Unit, Quantity, CostPrice, SalePrice, RackNo FROM Inventory")
        rows = cursor.fetchall()
        records = []
        for r in rows:
            records.append({
                "accessId": str(r[0]),
                "sku": str(r[1]),
                "name": str(r[2]),
                "category": str(r[3]),
                "brand": str(r[4]),
                "unit": str(r[5]),
                "quantity": int(r[6] or 0),
                "costPrice": float(r[7] or 0),
                "salePrice": float(r[8] or 0),
                "location": str(r[9] or "Main Shop")
            })
        payload = json.dumps({"records": records, "sourceFileName": "ElectricStore.accdb"}).encode('utf-8')
        req = urllib.request.Request(API_URL, data=payload, headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(req) as resp:
            res = json.loads(resp.read().decode())
            print(f"[{time.strftime('%X')}] Real-time Sync success: {res.get('addedCount')} added, {res.get('updatedCount')} updated.")
        cnxn.close()
    except Exception as e:
        print("Sync error:", e)

while True:
    sync_records()
    time.sleep(SYNC_INTERVAL_SEC)
`;
    res.setHeader('Content-Type', 'text/x-python');
    res.setHeader('Content-Disposition', 'attachment; filename="voltflow_access_sync.py"');
    return res.send(pythonScript);
  }

  // Windows PowerShell native script (no Python install needed!)
  const psScript = `# Al Haseeb Electric Store Native Windows MS Access Real-time Sync Agent
# Runs natively on Windows 10/11 using PowerShell & ADODB / OLEDB
param(
    [string]$DbPath = "C:\\ElectricStore\\ElectricStore.accdb",
    [string]$ApiUrl = "${serverUrl}/api/sync/access-db",
    [int]$IntervalSeconds = 30
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Al Haseeb Electric Store - Real-time MS Access Sync   " -ForegroundColor Yellow
Write-Host "   Database: $DbPath" -ForegroundColor White
Write-Host "   Server:   $ApiUrl" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan

function Run-AccessSync {
    try {
        if (-not (Test-Path $DbPath)) {
            Write-Warning "Access Database file not found at $DbPath. Please verify path."
            return
        }
        $conn = New-Object -ComObject ADODB.Connection
        $conn.Open("Provider=Microsoft.ACE.OLEDB.12.0;Data Source=$DbPath;Persist Security Info=False;")
        $rs = New-Object -ComObject ADODB.Recordset
        $rs.Open("SELECT * FROM Inventory", $conn, 3, 3)

        $items = @()
        while (-not $rs.EOF) {
            $item = @{
                accessId = [string]$rs.Fields.Item("ID").Value
                sku = [string]$rs.Fields.Item("ItemCode").Value
                name = [string]$rs.Fields.Item("ItemName").Value
                category = [string]$rs.Fields.Item("Category").Value
                quantity = [int]$rs.Fields.Item("Quantity").Value
                costPrice = [double]$rs.Fields.Item("CostPrice").Value
                salePrice = [double]$rs.Fields.Item("SalePrice").Value
            }
            $items += $item
            $rs.MoveNext()
        }
        $rs.Close()
        $conn.Close()

        $body = @{
            records = $items
            sourceFileName = (Split-Path $DbPath -Leaf)
        } | ConvertTo-Json -Depth 5

        $response = Invoke-RestMethod -Uri $ApiUrl -Method Post -Body $body -ContentType "application/json"
        Write-Host "[$((Get-Date).ToString('HH:mm:ss'))] Real-time Sync OK: $($items.Count) records pushed." -ForegroundColor Green
    }
    catch {
        Write-Host "[$((Get-Date).ToString('HH:mm:ss'))] Sync Exception: $_" -ForegroundColor Red
    }
}

while ($true) {
    Run-AccessSync
    Start-Sleep -Seconds $IntervalSeconds
}
`;
  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', 'attachment; filename="AlHaseeb_Access_Realtime_Sync.ps1"');
  res.send(psScript);
});

// Real-time Owner / Mobile Executive analytics
app.get('/api/analytics', requireAuth, (req: AuthedRequest, res) => {
  const data = loadData();
  const products = data.products || [];
  const sales = data.sales || [];
  const customers = data.customers || [];
  const suppliers = data.suppliers || INITIAL_SUPPLIERS;
  const purchases = data.purchases || INITIAL_PURCHASES;

  const totalStockItems = products.reduce((acc: number, p: any) => acc + (p.quantity || 0), 0);
  const totalStockCostValue = products.reduce((acc: number, p: any) => acc + ((p.quantity || 0) * (p.costPrice || 0)), 0);
  const totalStockRetailValue = products.reduce((acc: number, p: any) => acc + ((p.quantity || 0) * (p.salePrice || 0)), 0);
  const potentialProfit = totalStockRetailValue - totalStockCostValue;

  const totalSalesRevenue = sales.reduce((acc: number, s: any) => acc + (s.totalAmount || 0), 0);
  const totalProfitEarned = sales.reduce((acc: number, s: any) => acc + (s.profit || 0), 0);

  // Total Purchases & Party Payables (Suppliers & Vendors)
  const totalPurchasesValue = purchases.reduce((acc: number, p: any) => acc + (p.totalAmount || 0), 0);
  const totalPartyPayable = suppliers.reduce((acc: number, sup: any) => acc + (sup.balancePayable || 0), 0);

  // Customer Due (Receivables & Khata)
  const totalCustomerDue = customers.reduce((acc: number, c: any) => acc + (c.balanceDue || 0), 0);

  // Invoices Billed vs Paid
  const totalInvoicesBilled = sales.reduce((acc: number, s: any) => acc + (s.totalAmount || 0), 0);
  const totalInvoicesPaid = sales.reduce((acc: number, s: any) => acc + (s.amountPaid || 0), 0);
  const totalInvoicesUnpaid = sales.reduce((acc: number, s: any) => acc + (s.balanceDue || 0), 0);

  // Today's bills (Today's invoices and line details)
  const todayStr = new Date().toISOString().split('T')[0];
  const todayBills = sales.filter((s: any) => (s.date || '').startsWith(todayStr));
  const todayRevenue = todayBills.reduce((acc: number, s: any) => acc + (s.totalAmount || 0), 0);
  const todayProfit = todayBills.reduce((acc: number, s: any) => acc + (s.profit || 0), 0);

  // Optional custom date range query parameters (?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD)
  const qStart = typeof req.query.startDate === 'string' ? req.query.startDate : null;
  const qEnd = typeof req.query.endDate === 'string' ? req.query.endDate : null;
  let periodBills = todayBills;
  let periodRevenue = todayRevenue;
  let periodProfit = todayProfit;

  if (qStart && qEnd) {
    periodBills = sales.filter((s: any) => {
      const d = (s.date || '').slice(0, 10);
      return d >= qStart && d <= qEnd;
    });
    periodRevenue = periodBills.reduce((acc: number, s: any) => acc + (s.totalAmount || 0), 0);
    periodProfit = periodBills.reduce((acc: number, s: any) => acc + (s.profit || 0), 0);
  }

  // Low stock items list (Items below reorder threshold)
  const lowStockItems = products.filter((p: any) => p.quantity <= p.minStockAlert);

  // Category breakdown
  const categoryStats: Record<string, { count: number, totalStock: number, value: number }> = {};
  for (const p of products) {
    const cat = p.category || 'Other';
    if (!categoryStats[cat]) {
      categoryStats[cat] = { count: 0, totalStock: 0, value: 0 };
    }
    categoryStats[cat].count += 1;
    categoryStats[cat].totalStock += (p.quantity || 0);
    categoryStats[cat].value += (p.quantity || 0) * (p.salePrice || 0);
  }

  res.json({
    success: true,
    metrics: {
      todayBills,
      todayRevenue,
      todayProfit,
      todayBillsCount: todayBills.length,
      periodBills,
      periodRevenue,
      periodProfit,
      periodBillsCount: periodBills.length,
      totalSalesRevenue,
      totalProfitEarned,
      totalPurchasesValue,
      totalStockItems,
      totalStockCostValue,
      totalStockRetailValue,
      potentialProfit,
      totalPartyPayable,
      totalCustomerDue,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      invoicesStats: {
        totalBilled: totalInvoicesBilled,
        totalPaid: totalInvoicesPaid,
        totalUnpaid: totalInvoicesUnpaid,
        count: sales.length
      },
      suppliers,
      purchases,
      categoryStats
    }
  });
});

// Express app is exported for Vercel's serverless function entrypoint.
export default app;

async function startServer() {
  if (process.env.VERCEL) return;
  if (process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'))) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));
  } else {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  app.listen(PORT, '0.0.0.0', () => console.log(`Al Haseeb Electric Store running on port ${PORT}`));
}

if (!process.env.VERCEL) startServer();
