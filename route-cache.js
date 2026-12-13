/*
 * Shared train-route cache (browser localStorage, 90 days).
 *
 * Both tabs (Create Request -> "Show Train Route" and Prepare TA bill -> train no. auto-fill)
 * read and write the SAME entry, so a train looked up in one place is never fetched again in the
 * other. What is stored is a slim copy of the Worker's response (halting stations only), which
 * both tabs' own normalisers can read.
 *
 *   key:   rr_route_v1_<trainNo>
 *   value: { savedAt: <ms>, body: { success: true, data: { train: {...}, route: [...] } } }
 */
(function () {
  var PREFIX = 'rr_route_v1_';
  var TTL_MS = 90 * 86400000; // 90 days
  var LEGACY_MIGRATED_KEY = 'rr_route_legacy_migrated_v1';

  function lsGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { window.localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }
  function lsRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) {}
  }
  function lsKeys() {
    var keys = [];
    try {
      for (var i = 0; i < window.localStorage.length; i++) keys.push(window.localStorage.key(i));
    } catch (e) {}
    return keys;
  }

  function isFresh(savedAt) {
    return typeof savedAt === 'number' && savedAt <= Date.now() + 60000 && (Date.now() - savedAt) <= TTL_MS;
  }

  // Keep only what the app uses: train header + halting stations.
  function slim(body) {
    var payload = body && body.data ? body.data : null;
    if (!payload) return null;
    var rawTrain = payload.train || payload;
    var rawStops = payload.route || payload.stops || payload.schedule || (rawTrain && rawTrain.route) || [];
    if (!Array.isArray(rawStops)) return null;

    var route = [];
    rawStops.forEach(function (stop, idx) {
      if (!stop || stop.isHalt === false) return;
      var st = stop.station || {};
      route.push({
        sequence: typeof stop.sequence === 'number' ? stop.sequence : (idx + 1),
        station: {
          code: String(st.code || stop.stationCode || stop.code || ''),
          name: String(st.name || stop.stationName || stop.name || '')
        },
        isHalt: true,
        platform: stop.platform != null ? String(stop.platform) : '',
        arrival: stop.arrival ? String(stop.arrival) : '',
        arrivalDay: typeof stop.arrivalDay === 'number' ? stop.arrivalDay : 1,
        departure: stop.departure ? String(stop.departure) : '',
        departureDay: typeof stop.departureDay === 'number' ? stop.departureDay : 1,
        distance: typeof stop.distance === 'number' ? stop.distance : null
      });
    });
    if (!route.length) return null;

    var t = rawTrain && typeof rawTrain === 'object' ? rawTrain : {};
    function endpoint(o) {
      return o && (o.name || o.code) ? { name: String(o.name || o.code), code: String(o.code || '') } : null;
    }
    return {
      success: true,
      data: {
        train: {
          number: String(t.number || t.trainNumber || ''),
          name: String(t.name || t.trainName || ''),
          type: String(t.type || ''),
          distance: typeof t.distance === 'number' ? t.distance : null,
          runDays: Array.isArray(t.runDays) ? t.runDays.map(function (d) { return String(d).toLowerCase(); }) : [],
          source: endpoint(t.source),
          destination: endpoint(t.destination)
        },
        route: route
      }
    };
  }

  // Delete expired / unreadable entries (also frees space when storage is full).
  function prune() {
    lsKeys().forEach(function (key) {
      if (!key || key.indexOf(PREFIX) !== 0) return;
      var keep = false;
      try {
        var parsed = JSON.parse(lsGet(key));
        keep = !!(parsed && isFresh(parsed.savedAt) && parsed.body);
      } catch (e) {}
      if (!keep) lsRemove(key);
    });
  }

  function read(trainNo) {
    var key = PREFIX + trainNo;
    var raw = lsGet(key);
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.body && isFresh(parsed.savedAt)) return parsed.body;
    } catch (e) {}
    lsRemove(key); // expired or corrupt
    return null;
  }

  // Pass the raw Worker response; only a response that has halting stations is stored.
  function write(trainNo, body) {
    var s = slim(body);
    if (!s) return false;
    var key = PREFIX + trainNo;
    var val = JSON.stringify({ savedAt: Date.now(), body: s });
    if (lsSet(key, val)) return true;
    prune();
    return lsSet(key, val);
  }

  // One-time move of the two older caches (trr_cache_<n> and tr_<n>) into the shared one,
  // keeping their original save time, so routes already cached are not lost.
  function migrateLegacy() {
    if (lsGet(LEGACY_MIGRATED_KEY) === '1') return;
    lsKeys().forEach(function (key) {
      var m = key && key.match(/^(trr_cache_|tr_)(\d{4,5})$/);
      if (!m) return;
      var num = m[2];
      try {
        var parsed = JSON.parse(lsGet(key));
        var savedAt = parsed && (typeof parsed.ts === 'number' ? parsed.ts : parsed.savedAt);
        var data = parsed && parsed.data;
        if (data && isFresh(savedAt) && !lsGet(PREFIX + num)) {
          var body = null;
          if (m[1] === 'trr_cache_' && data.route) {
            body = { data: { train: data.train || {}, route: data.route } };
          } else if (m[1] === 'tr_' && Array.isArray(data.stops)) {
            body = {
              data: {
                train: { number: data.trainNo || num, name: data.trainName || '' },
                route: data.stops.map(function (s, i) {
                  return {
                    sequence: typeof s.seq === 'number' ? s.seq : i + 1,
                    station: { code: s.stationCode || '', name: s.stationName || '' },
                    arrival: s.arrival || '',
                    departure: s.departure || ''
                  };
                })
              }
            };
          }
          var s2 = body && slim(body);
          if (s2) lsSet(PREFIX + num, JSON.stringify({ savedAt: savedAt, body: s2 }));
        }
      } catch (e) {}
      lsRemove(key);
    });
    lsSet(LEGACY_MIGRATED_KEY, '1');
  }

  migrateLegacy();
  prune();

  window.RouteCache = { read: read, write: write, prune: prune, TTL_MS: TTL_MS, KEY_PREFIX: PREFIX };
})();
