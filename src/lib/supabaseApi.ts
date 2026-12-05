import { supabase } from './supabase';

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => ok({ success: false, message }, status);
const unwrap = (rows: any[] | null) => (rows || []).map((r) => r.data ?? r);
const parseBody = async (init?: RequestInit) => init?.body ? JSON.parse(String(init.body)) : {};

// Admin user management runs as Postgres functions (see
// supabase/migrations/20261204_sql_admin_no_edge_functions.sql). Each function
// verifies the caller is an active admin, so no Edge Function is needed.
// Supabase returns at most 1000 rows per request, so large tables (bills, products)
// must be read page by page or only the first 1000 rows would ever appear.
async function fetchAll(table: string, cols = 'id,data'): Promise<{ data: any[]; error: any }> {
  const size = 1000, out: any[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from(table).select(cols).order('id').range(from, from + size - 1);
    if (error) return { data: [], error };
    out.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return { data: out, error: null };
}

async function adminRpc(action: string, p: Record<string, any> = {}) {
  const call = (fn: string, args?: Record<string, unknown>) => supabase.rpc(fn, args);
  let res;
  switch (action) {
    case 'list': res = await call('admin_list_users'); break;
    case 'check': res = await call('admin_check_username', { p_username: String(p.username || '') }); break;
    case 'create': res = await call('admin_create_user', { p_email: String(p.email || ''), p_username: String(p.username || ''), p_full_name: String(p.fullName || ''), p_password: String(p.password || '') }); break;
    case 'update': res = await call('admin_update_user', { p_user_id: p.userId, p_full_name: String(p.fullName || '') }); break;
    case 'status': res = await call('admin_set_user_status', { p_user_id: p.userId, p_active: Boolean(p.isActive) }); break;
    case 'password': res = await call('admin_reset_password', { p_user_id: p.userId, p_password: String(p.password || '') }); break;
    case 'delete': res = await call('admin_delete_user', { p_user_id: p.userId }); break;
    default: throw new Error('Unsupported action.');
  }
  if (res.error) throw res.error;
  return res.data;
}

export async function supabaseApiFetch(input: RequestInfo | URL, init: RequestInit = {}, user: any): Promise<Response> {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin);
  const path = url.pathname;
  const method = (init.method || 'GET').toUpperCase();
  const body = await parseBody(init);
  try {
    if (!user) return fail('Authentication required.', 401);
    if (path === '/api/inventory' || path === '/api/orders/products') {
      const { data, error } = await fetchAll('products');
      if (error) throw error;
      let products = unwrap(data).map((p: any) => ({ ...p, id: p.id || p.accessId }));
      if (path.endsWith('/products')) {
        const q = (url.searchParams.get('search') || '').toLowerCase();
        products = products.filter((p: any) => !q || [p.name,p.sku,p.brand,p.category].some((v) => String(v || '').toLowerCase().includes(q)));
        return ok({ success: true, products: products.map((p: any) => ({ id:p.id, accessId:p.accessId, sku:p.sku||'', name:p.name||'', category:p.category||'', brand:p.brand||'', unit:p.unit||'Pcs', quantity:Number(p.quantity)||0, minStockAlert:Number(p.minStockAlert)||0, location:p.location||'' })) });
      }
      return ok({ success: true, products });
    }
    if (['/api/sales','/api/customers','/api/suppliers'].includes(path)) {
      const table = path.split('/').pop()!;
      const { data, error } = await fetchAll(table);
      if (error) throw error;
      const rows = unwrap(data);
      return ok({ success: true, [table]: rows });
    }
    if (path === '/api/store/config' && method === 'GET') {
      const { data, error } = await supabase.from('store_config').select('data').eq('id','main').maybeSingle();
      if (error) throw error;
      return ok({ success: true, config: data?.data || { shopName:'Al Haseeb Electric Store', currency:'PKR', currencySymbol:'Rs.' } });
    }
    if (path === '/api/analytics') {
      const [s,p,c,sup] = await Promise.all([
        fetchAll('sales'), fetchAll('products'),
        fetchAll('customers'), fetchAll('suppliers')
      ]);
      for (const r of [s,p,c,sup]) if (r.error) throw r.error;
      const sales = (s.data||[]).map((x:any)=>x.data), products=(p.data||[]).map((x:any)=>x.data), suppliers=(sup.data||[]).map((x:any)=>x.data);
      const today = new Date().toISOString().slice(0,10), todayBills = sales.filter((x:any)=>String(x.date||'').startsWith(today));
      const sum = (arr:any[], key:string) => arr.reduce((n,x)=>n+(Number(x[key])||0),0);
      const lowStockItems=products.filter((x:any)=>Number(x.quantity||0)<=Number(x.minStockAlert||0));
      const metrics = { todayBills, todayRevenue:sum(todayBills,'totalAmount'), todayProfit:sum(todayBills,'profit'), todayBillsCount:todayBills.length, totalSalesRevenue:sum(sales,'totalAmount'), totalProfitEarned:sum(sales,'profit'), totalPurchasesValue:0, totalStockItems:products.length, totalStockCostValue:products.reduce((n:any,x:any)=>n+(Number(x.quantity)||0)*(Number(x.costPrice)||0),0), totalStockRetailValue:products.reduce((n:any,x:any)=>n+(Number(x.quantity)||0)*(Number(x.salePrice)||0),0), potentialProfit:products.reduce((n:any,x:any)=>n+(Number(x.quantity)||0)*((Number(x.salePrice)||0)-(Number(x.costPrice)||0)),0), totalPartyPayable:suppliers.reduce((n:number,x:any)=>n+(Number(x.balancePayable)||0),0), totalCustomerDue:sum((c.data||[]).map((x:any)=>x.data),'balanceDue'), lowStockCount:lowStockItems.length, lowStockItems, invoicesStats:{totalBilled:sum(sales,'totalAmount'),totalPaid:sum(sales,'amountPaid'),totalUnpaid:sum(sales,'balanceDue'),count:sales.length}, suppliers, purchases:[] };
      return ok({ success:true, metrics });
    }
    if (path === '/api/access-tables' && method === 'GET') {
      const { data, error } = await supabase.from('access_table_rows').select('table_name');
      if (error) throw error;
      const counts = new Map<string, number>();
      for (const row of data || []) counts.set(row.table_name, (counts.get(row.table_name) || 0) + 1);
      return ok({ success:true, tables:Array.from(counts, ([name,count]) => ({ name, count })).sort((a,b) => a.name.localeCompare(b.name)) });
    }
    const accessTableMatch = path.match(/^\/api\/access-tables\/([^/]+)$/);
    if (accessTableMatch && method === 'GET') {
      const tableName = decodeURIComponent(accessTableMatch[1]);
      const page = Math.max(0, Number(url.searchParams.get('page') || 0));
      const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get('pageSize') || 100)));
      const { data, error } = await supabase.from('access_table_rows').select('record_key,data').eq('table_name', tableName).order('record_key').range(page * pageSize, page * pageSize + pageSize - 1);
      if (error) throw error;
      return ok({ success:true, table:tableName, rows:(data || []).map((r:any) => ({ id:r.record_key, ...r.data })), page, pageSize });
    }
    if (path === '/api/sync/status') return ok({ success:true, status:'agent-managed', message:'Synchronization runs on the Windows PC agent.' });
    if (path === '/api/store/config' && method === 'PUT') return fail('Store configuration is read-only in the web application. Change it in Access.', 403);

    if (path === '/api/users' || path.startsWith('/api/users/')) {
      const suffix = path.replace('/api/users','');
      const action = method === 'GET' && !suffix ? 'list'
        : suffix === '/check-username' ? 'check'
        : method === 'POST' && !suffix ? 'create'
        : suffix.endsWith('/password') ? 'password'
        : suffix.endsWith('/status') ? 'status'
        : method === 'DELETE' ? 'delete'
        : method === 'PUT' ? 'update' : 'unknown';
      const id = suffix.split('/').filter(Boolean)[0];
      const payload = { ...body, userId:id, username:url.searchParams.get('username') || body.username };
      const data = await adminRpc(action, payload);
      return ok(data, action === 'create' ? 201 : 200);
    }

    if (path.startsWith('/api/orders')) {
      if (path === '/api/orders/products') return fail('Invalid route',404);
      if (path === '/api/orders' && method === 'POST') {
        if (user.role !== 'admin') return fail('Administrator access required.',403);
        const items = Array.isArray(body.items) ? body.items : [];
        if (!body.orderNumber || !items.length) return fail('Order number and at least one item are required.');
        const { data: dup } = await supabase.from('company_orders').select('id').eq('order_number',body.orderNumber).maybeSingle();
        if (dup) return fail('This order number already exists.',409);
        const now = new Date().toISOString();
        const order = { id: crypto.randomUUID(), orderNumber:String(body.orderNumber), companyName:String(body.companyName||''), orderDate:now, requestedByUserId:user.id, requestedByName:user.fullName, requestedByUsername:user.username, items:items.map((it:any,i:number)=>({...it,id:`oi-${i}-${crypto.randomUUID().slice(0,8)}`})), totalItems:items.length, totalQuantity:items.reduce((n:number,it:any)=>n+(Number(it.quantity)||0),0), generalRemarks:String(body.generalRemarks||''), status:'Pending', approvalRemarks:'', approvedByName:'', reviewedAt:null, createdAt:now, updatedAt:now };
        const { error } = await supabase.from('company_orders').insert({ id:order.id, order_number:order.orderNumber, company_name:String(body.companyName||'Not specified'), remarks:order.generalRemarks, items:order.items, status:'Pending', created_by:user.id, order_data:order });
        if (error) throw error;
        return ok({ success:true, order },201);
      }
      if (path === '/api/orders' || path === '/api/orders/my') {
        const { data,error } = await supabase.from('company_orders').select('order_data,created_at').order('created_at',{ascending:false});
        if (error) throw error;
        const orders=(data||[]).map((x:any)=>x.order_data).filter(Boolean);
        return ok({success:true,orders});
      }
      const statusMatch=path.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        if(user.role!=='admin') return fail('Administrator access required.',403);
        const {data,error}=await supabase.from('company_orders').select('order_data').eq('id',statusMatch[1]).single(); if(error) throw error;
        const order={...data.order_data,status:body.status,approvalRemarks:body.approvalRemarks||'',approvedByName:user.fullName,reviewedAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
        const {error:updateError}=await supabase.from('company_orders').update({status:String(body.status).toLowerCase(),remarks:order.approvalRemarks,order_data:order}).eq('id',statusMatch[1]); if(updateError) throw updateError;
        return ok({success:true,order,message:'Order updated.'});
      }
    }
    return fail('This API operation is not supported by the Supabase frontend.',404);
  } catch (error:any) {
    console.error('Supabase operation failed', error);
    return fail(error?.message || 'Supabase request failed.', 500);
  }
}
