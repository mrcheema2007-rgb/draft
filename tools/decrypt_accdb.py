"""Decrypt a password-protected Access 2010+ (.accdb, Office Agile encryption) file.
Usage: python decrypt_accdb.py in.accdb out.accdb PASSWORD"""
import sys, re, base64, hashlib
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

def rc4(key, n):
    S = list(range(256)); j = 0
    for i in range(256):
        j = (j + S[i] + key[i % len(key)]) % 256; S[i], S[j] = S[j], S[i]
    i = j = 0; out = bytearray()
    for _ in range(n):
        i = (i + 1) % 256; j = (j + S[i]) % 256; S[i], S[j] = S[j], S[i]
        out.append(S[(S[i] + S[j]) % 256])
    return bytes(out)

def main(src, dst, password):
    d = bytearray(open(src, 'rb').read())
    ln = int.from_bytes(d[0x299:0x29b], 'little')
    x = d.find(b'<?xml', 0, 4096)
    xml = d[x:x + ln - 8].decode()
    g = lambda tag, a: re.search(r'<%s[^>]*?\b%s="([^"]*)"' % (tag, a), xml).group(1)
    ksalt = base64.b64decode(g('keyData', 'saltValue'))
    esalt = base64.b64decode(g('p:encryptedKey', 'saltValue'))
    spin = int(g('p:encryptedKey', 'spinCount'))
    keybits = int(g('p:encryptedKey', 'keyBits'))
    ev_in = base64.b64decode(g('p:encryptedKey', 'encryptedVerifierHashInput'))
    ev_val = base64.b64decode(g('p:encryptedKey', 'encryptedVerifierHashValue'))
    ekey = base64.b64decode(g('p:encryptedKey', 'encryptedKeyValue'))
    H = lambda b: hashlib.sha512(b).digest()
    h = H(esalt + password.encode('utf-16le'))
    for i in range(spin):
        h = H(i.to_bytes(4, 'little') + h)
    def derive(block):
        k = H(h + block)[:keybits // 8]
        return k.ljust(keybits // 8, b'\x36')
    def aes(key, iv, data, enc=False):
        c = Cipher(algorithms.AES(key), modes.CBC(iv))
        o = c.decryptor() if not enc else c.encryptor()
        return o.update(data) + o.finalize()
    vin = aes(derive(bytes.fromhex('fea7d2763b4b9e79')), esalt, ev_in)
    vval = aes(derive(bytes.fromhex('d7aa0f6d3061344e')), esalt, ev_val)
    if H(vin) != vval[:64]:
        sys.exit('WRONG PASSWORD')
    mask = rc4(bytes.fromhex('c7da396b'), 126)          # standard Jet header mask (starts at 0x18)
    enc_key = bytes(a ^ b for a, b in zip(d[0x3e:0x42], mask[0x3e-0x18:0x3e-0x18+4]))
    secret = aes(derive(bytes.fromhex('146e0be7abacd0d6')), esalt, ekey)
    for pg in range(1, len(d) // 4096):
        # MS Access: block key = page number (LE32) XOR 4-byte encoding key at header offset 0x3E
        blk = bytes(a ^ b for a, b in zip(pg.to_bytes(4, 'little'), enc_key))
        iv = H(ksalt + blk)[:16]
        d[pg*4096:(pg+1)*4096] = aes(secret, iv, bytes(d[pg*4096:(pg+1)*4096]))
    d[0x3e:0x42] = mask[0x3e-0x18:0x3e-0x18+4]   # clear encoding key so mdbtools/other readers treat it as plain
    open(dst, 'wb').write(d)
    print('password OK, decrypted', len(d)//4096 - 1, 'pages')

main(*sys.argv[1:4])
