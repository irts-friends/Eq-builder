/* secure-store.js - encrypted localStorage for personal details.
 *
 * Values are encrypted with AES-256-GCM (WebCrypto) before they reach localStorage. The key is a
 * non-extractable CryptoKey kept in IndexedDB, so the text stored in localStorage cannot be read on
 * its own (dev tools, profile backups, copied browser data). The key name is bound to each value, so
 * a value cannot be swapped between keys. If WebCrypto or IndexedDB is unavailable nothing is saved:
 * there is no plaintext fallback.
 *
 * Note: this protects data at rest. It does not defend against script running inside this page.
 */
(function () {
  'use strict';
  var DB_NAME = 'eqb-secure';
  var STORE = 'keys';
  var KEY_ID = 'aes-gcm-v1';
  var PREFIX = 'enc1.';
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var keyPromise = null;
  var latest = {};
  var running = {};

  function supported() {
    try { return !!(window.crypto && window.crypto.subtle && window.indexedDB); } catch (e) { return false; }
  }

  function toB64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }

  function fromB64(str) {
    var bin = atob(str), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB unavailable')); };
      req.onblocked = function () { reject(new Error('IndexedDB blocked')); };
    });
  }

  // Get-or-create the key inside one transaction so two tabs cannot end up with different keys.
  function getKey() {
    if (!keyPromise) {
      keyPromise = (async function () {
        var db = await openDb();
        var candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE, 'readwrite');
          var os = tx.objectStore(STORE);
          var chosen = candidate;
          var g = os.get(KEY_ID);
          g.onsuccess = function () {
            if (g.result) chosen = g.result;
            else os.put(candidate, KEY_ID);
          };
          tx.oncomplete = function () { resolve(chosen); };
          tx.onerror = tx.onabort = function () { reject(tx.error || new Error('Key store failed')); };
        });
      })();
      keyPromise.catch(function () { keyPromise = null; });
    }
    return keyPromise;
  }

  async function encryptTo(name, value) {
    var key = await getKey();
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(name) }, key, enc.encode(String(value)));
    return PREFIX + toB64(iv) + '.' + toB64(ct);
  }

  async function decryptFrom(name, raw) {
    var parts = raw.slice(PREFIX.length).split('.');
    if (parts.length !== 2) throw new Error('Bad format');
    var key = await getKey();
    var plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(parts[0]), additionalData: enc.encode(name) }, key, fromB64(parts[1]));
    return dec.decode(plain);
  }

  async function write(name, value) {
    if (!supported()) return false;
    try {
      localStorage.setItem(name, await encryptTo(name, value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function removeItem(name) {
    delete latest[name];
    try { localStorage.removeItem(name); } catch (e) {}
  }

  // Resolves to the stored string, or null when nothing (readable) is stored.
  async function getItem(name) {
    var raw;
    try { raw = localStorage.getItem(name); } catch (e) { return null; }
    if (raw === null) return null;
    if (raw.indexOf(PREFIX) === 0) {
      try {
        return await decryptFrom(name, raw);
      } catch (e) {
        removeItem(name);   // tampered, or the key was cleared: treat as empty
        return null;
      }
    }
    // Plain text saved by an earlier version: encrypt it now; never leave plain text behind.
    var ok = await write(name, raw);
    if (!ok) removeItem(name);
    return raw;
  }

  // Writes are serialised per key and the newest value wins, so rapid typing never reorders them.
  function setItem(name, value) {
    latest[name] = String(value);
    if (running[name]) return running[name];
    running[name] = (async function () {
      try {
        while (Object.prototype.hasOwnProperty.call(latest, name)) {
          var v = latest[name];
          delete latest[name];
          await write(name, v);
        }
      } finally {
        delete running[name];
      }
    })();
    return running[name];
  }

  window.SecureStore = { getItem: getItem, setItem: setItem, removeItem: removeItem, isSupported: supported };
})();
