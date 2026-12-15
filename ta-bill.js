(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('viewTaBill')) return;

  var EMP_STORAGE_KEY = 'ta-emp-details-v2';
  var EMP_LOCK_KEY = 'ta-emp-locked-v2';

  var LEVEL_RATES = {
    '6': 1000, '7': 1000, '8': 1000,
    '9': 1125, '10': 1125, '11': 1125,
    '12': 1250, '13': 1250, '13A': 1250,
    '14': 1500, '15': 1500
  };

  var EMP_DEFAULTS = {
    taYear: '2026',
    taName: '',
    taDesignation: 'IRMS (Traffic) 202_',
    taDept: 'Admin/General',
    taHq: 'IRITM/LKO',
    taPfNo: '0642980xxxx',
    taHrmsId: '',
    taBillUnit: '0306-013',
    taPay: '',
    taLevel: '10',
    taDailyRate: '1125',
    taDoa: '',
    taRailway: 'Northern Railway (NR)',
    taRules: 'As per Extant Rules',
    taTravelMode: 'Rail'
  };

  var EMP_PERSIST_IDS = [
    'taYear', 'taName', 'taDesignation', 'taDept', 'taHq',
    'taPfNo', 'taHrmsId', 'taBillUnit', 'taPay', 'taLevel', 'taDailyRate',
    'taDoa', 'taRailway', 'taRules', 'taTravelMode'
  ];

  var EMP_LOCKABLE_IDS = [
    'taMonth', 'taYear', 'taName', 'taDesignation', 'taDept', 'taHq',
    'taPfNo', 'taHrmsId', 'taBillUnit', 'taPay', 'taLevel', 'taDoa',
    'taRailway', 'taRules'
  ];

  var journeys = [];
  var entryBodyCollapsed = false; // user-driven; only takes effect while at least one entry exists
  var taSignatureUrl = ''; // transparent blue-ink PNG data URL, '' when none
  var editingId = null;
  var activeEntryType = 'travel';
  var empLocked = false;
  var previewVisible = true;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showValidationPopup(titleText, errorsList) {
    if (!errorsList || !errorsList.length) return;
    var existing = document.getElementById('taValidationModal');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    var backdrop = document.createElement('div');
    backdrop.id = 'taValidationModal';
    backdrop.className = 'ta-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    var modal = document.createElement('div');
    modal.className = 'ta-modal-card';

    var h = document.createElement('h3');
    h.className = 'ta-modal-title';
    h.textContent = titleText || 'Please fix the following required fields';
    modal.appendChild(h);

    var ul = document.createElement('ul');
    ul.className = 'ta-modal-list';
    errorsList.forEach(function (msg) {
      var li = document.createElement('li');
      li.textContent = msg;
      ul.appendChild(li);
    });
    modal.appendChild(ul);

    var actions = document.createElement('div');
    actions.className = 'actions';
    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn';
    okBtn.textContent = 'OK';
    okBtn.addEventListener('click', function () {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      var firstBad = document.querySelector('#viewTaBill .field.needs-fill input:not([readonly]), #viewTaBill .field.needs-fill select:not(:disabled)');
      if (firstBad) {
        try { firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        firstBad.focus();
      }
    });
    actions.appendChild(okBtn);
    modal.appendChild(actions);

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    okBtn.focus();
  }

  // ---- Employee Details Validation & Persistence ----
  function syncDailyRateFromLevel() {
    var lvl = $('taLevel') ? $('taLevel').value : '10';
    var rate = LEVEL_RATES[lvl] || 1125;
    if ($('taDailyRate')) {
      $('taDailyRate').value = String(rate);
      $('taDailyRate').readOnly = true;
    }
    return rate;
  }

  function setFieldError(id, hasError) {
    var el = $(id);
    if (!el) return;
    var wrap = el.closest('.field');
    if (wrap) wrap.classList.toggle('needs-fill', !!hasError);
  }

  function clearFieldErrors(ids) {
    (ids || []).forEach(function (id) { setFieldError(id, false); });
  }

  function validateEmployeeDetails(highlight) {
    var errors = [];
    var shouldHighlight = highlight !== false;

    var monthVal = $('taMonth') ? $('taMonth').value.trim() : '';
    var yearVal = $('taYear') ? $('taYear').value.trim() : '';
    var nameVal = $('taName') ? $('taName').value.trim() : '';
    var desigVal = $('taDesignation') ? $('taDesignation').value.trim() : '';
    var deptVal = $('taDept') ? $('taDept').value.trim() : '';
    var hqVal = $('taHq') ? $('taHq').value.trim() : '';
    var pfVal = $('taPfNo') ? $('taPfNo').value.trim() : '';
    var hrmsVal = $('taHrmsId') ? $('taHrmsId').value.trim() : '';
    var billUnitVal = $('taBillUnit') ? $('taBillUnit').value.trim() : '';
    var payVal = $('taPay') ? $('taPay').value.trim() : '';
    var levelVal = $('taLevel') ? $('taLevel').value.trim() : '';
    var dailyRateVal = $('taDailyRate') ? $('taDailyRate').value.trim() : '';
    var doaVal = $('taDoa') ? $('taDoa').value.trim() : '';
    var railwayVal = $('taRailway') ? $('taRailway').value.trim() : '';
    var rulesVal = $('taRules') ? $('taRules').value.trim() : '';

    var badMonth = !monthVal;
    if (badMonth) errors.push('Month is mandatory.');

    var badYear = !yearVal || !/^(2026|2027)$/.test(yearVal);
    if (badYear) errors.push('Year is mandatory (select 2026 or 2027).');

    var badName = false;
    if (!nameVal) {
      badName = true;
      errors.push('Officer name is mandatory.');
    } else if (/\d/.test(nameVal)) {
      badName = true;
      errors.push('Officer name must not contain any numbers.');
    }

    var badDesig = !desigVal;
    if (badDesig) errors.push('Designation is mandatory.');

    var badDept = !deptVal;
    if (badDept) errors.push('Department is mandatory.');

    var badHq = !hqVal;
    if (badHq) errors.push('Headquarters is mandatory.');

    var pfDigits = pfVal.replace(/\D/g, '');
    var badPf = !pfVal || !/^\d+$/.test(pfVal) || pfDigits.length < 4;
    if (badPf) {
      errors.push('PF No. / Employee ID is mandatory and must be a number (replace xxxx with your last 4 digits).');
    }

    var badHrms = !hrmsVal;
    if (badHrms) {
      errors.push('HRMS ID is mandatory.');
    }

    var badBillUnit = !billUnitVal;
    if (badBillUnit) errors.push('Bill Unit No. is mandatory.');

    var badPay = !payVal || !/^\d+(\.\d+)?$/.test(payVal) || parseFloat(payVal) <= 0;
    if (badPay) errors.push('Basic pay is mandatory and must be a valid amount.');

    var badLevel = !levelVal;
    if (badLevel) errors.push('Pay level is mandatory.');

    var badDailyRate = !dailyRateVal || isNaN(parseFloat(dailyRateVal)) || parseFloat(dailyRateVal) <= 0;
    if (badDailyRate) errors.push('Daily TA Rate is missing.');

    var badDoa = !doaVal;
    if (badDoa) errors.push('Date of Appointment is mandatory.');

    var badRailway = !railwayVal;
    if (badRailway) errors.push('Railway Zone is mandatory.');

    var badRules = !rulesVal;
    if (badRules) errors.push('Rules by which governed is mandatory.');

    if (shouldHighlight) {
      setFieldError('taMonth', badMonth);
      setFieldError('taYear', badYear);
      setFieldError('taName', badName);
      setFieldError('taDesignation', badDesig);
      setFieldError('taDept', badDept);
      setFieldError('taHq', badHq);
      setFieldError('taPfNo', badPf);
      setFieldError('taHrmsId', badHrms);
      setFieldError('taBillUnit', badBillUnit);
      setFieldError('taPay', badPay);
      setFieldError('taLevel', badLevel);
      setFieldError('taDailyRate', badDailyRate);
      setFieldError('taDoa', badDoa);
      setFieldError('taRailway', badRailway);
      setFieldError('taRules', badRules);
    }

    return errors;
  }

  var empLoaded = false;              // saved details have been read (and decrypted)
  var empTouchedBeforeLoad = false;   // user typed before they arrived: never overwrite that

  function saveEmployeeDetails() {
    var obj = {};
    EMP_PERSIST_IDS.forEach(function (id) {
      var el = $(id);
      if (el) obj[id] = el.value;
    });
    if (obj.taYear !== '2026' && obj.taYear !== '2027') {
      obj.taYear = '2026';
    }
    if (empLoaded && window.SecureStore) SecureStore.setItem(EMP_STORAGE_KEY, JSON.stringify(obj));
  }

  function applyEmployeeLockState(locked) {
    empLocked = !!locked;
    EMP_LOCKABLE_IDS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (el.tagName === 'SELECT') el.disabled = empLocked;
      else el.readOnly = empLocked;
    });
    if ($('taDailyRate')) {
      $('taDailyRate').readOnly = true;
    }
    if ($('taSaveEmpBtn')) {
      $('taSaveEmpBtn').hidden = empLocked;
      $('taSaveEmpBtn').disabled = empLocked;
    }
    if ($('taEditEmpBtn')) {
      $('taEditEmpBtn').hidden = !empLocked;
    }
    if ($('taEmpLockHint')) {
      $('taEmpLockHint').textContent = empLocked
        ? ''
        : 'Month starts blank on reset; other employee details are remembered after saving.';
      $('taEmpLockHint').hidden = empLocked;
    }
    try {
      localStorage.setItem(EMP_LOCK_KEY, empLocked ? '1' : '0');
    } catch (e) {}
    syncCollapsibleSections();
  }

  // Collapsible cards:
  //  - Employee details: collapsed only while saved/locked AND free of errors (e.g. month not
  //    selected keeps it open). While locked with no month yet, the Month dropdown stays usable.
  //  - Entry form: collapsed after an entry is added, only while at least one entry exists;
  //    the two tabs read "Add Travel Entry" / "Add Non-Travel Entry" while collapsed.
  function syncCollapsibleSections() {
    var empCollapsed = empLocked && validateEmployeeDetails(false).length === 0;
    if ($('taEmpFields')) $('taEmpFields').hidden = empCollapsed;
    if ($('taMonth')) $('taMonth').disabled = empLocked && !!$('taMonth').value;

    var entryCollapsed = entryBodyCollapsed && journeys.length > 0;
    if ($('taEntryBody')) $('taEntryBody').hidden = entryCollapsed;
    if ($('taSubTabTravel')) $('taSubTabTravel').textContent = entryCollapsed ? 'Add Travel Entry' : 'Travel Entry';
    if ($('taSubTabNonTravel')) $('taSubTabNonTravel').textContent = entryCollapsed ? 'Add Non-Travel Entry' : 'Non-travel Entry';
  }

  function loadEmployeeDetails() {
    if ($('taMonth')) $('taMonth').value = '';
    if ($('taYear')) $('taYear').value = '2026';
    if ($('taDesignation')) $('taDesignation').value = EMP_DEFAULTS.taDesignation;
    if ($('taDept')) $('taDept').value = EMP_DEFAULTS.taDept;
    if ($('taHq')) $('taHq').value = EMP_DEFAULTS.taHq;
    if ($('taPfNo')) $('taPfNo').value = EMP_DEFAULTS.taPfNo;
    if ($('taBillUnit')) $('taBillUnit').value = EMP_DEFAULTS.taBillUnit;
    if ($('taLevel')) $('taLevel').value = EMP_DEFAULTS.taLevel;
    if ($('taRailway')) $('taRailway').value = EMP_DEFAULTS.taRailway;
    if ($('taRules')) $('taRules').value = EMP_DEFAULTS.taRules;

    var store = window.SecureStore;
    var saved = null;
    return (store ? store.getItem(EMP_STORAGE_KEY) : Promise.resolve(null)).then(function (raw) {
      try { saved = JSON.parse(raw || 'null'); } catch (e) { saved = null; }
      if (empTouchedBeforeLoad) return null;
      if (saved && typeof saved === 'object') {
        EMP_PERSIST_IDS.forEach(function (id) {
          if (saved[id] !== undefined && saved[id] !== '' && $(id)) {
            if (id === 'taYear') {
              $(id).value = (saved[id] === '2026' || saved[id] === '2027') ? saved[id] : '2026';
            } else {
              $(id).value = saved[id];
            }
          }
        });
        return null;
      }
      // Nothing saved yet: borrow the name remembered by the Create request tab.
      return store ? store.getItem('eq-ref').then(function (refRaw) {
        var eqRef = null;
        try { eqRef = JSON.parse(refRaw || 'null'); } catch (e) {}
        if (eqRef) {
          var nm = eqRef.n === '__other__' ? (eqRef.o || '') : (eqRef.n || '');
          if (nm && !/\d/.test(nm) && $('taName') && !$('taName').value) $('taName').value = nm;
        }
      }) : null;
    }).catch(function () {}).then(function () {
      empLoaded = true;
      syncDailyRateFromLevel();
      var wasLocked = false;
      try {
        wasLocked = localStorage.getItem(EMP_LOCK_KEY) === '1';
      } catch (e) {}
      // Only start locked if the details it protects were actually restored.
      applyEmployeeLockState(wasLocked && !!saved && !empTouchedBeforeLoad);
    });
  }

  if ($('taSaveEmpBtn')) {
    $('taSaveEmpBtn').addEventListener('click', function () {
      var errs = validateEmployeeDetails();
      if (errs.length) {
        showValidationPopup('Cannot Save Employee Details', errs);
        return;
      }
      saveEmployeeDetails();
      applyEmployeeLockState(true);
      renderAll();
    });
  }

  if ($('taEditEmpBtn')) {
    $('taEditEmpBtn').addEventListener('click', function () {
      applyEmployeeLockState(false);
    });
  }

  $('taLevel').addEventListener('change', function () {
    syncDailyRateFromLevel();
    saveEmployeeDetails();
    updateEntryRateBox();
    renderAll();
  });

  EMP_PERSIST_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      if (!empLoaded) empTouchedBeforeLoad = true;
      saveEmployeeDetails();
      updateEntryRateBox();
      scheduleRender();
    });
    el.addEventListener('change', function () {
      if (!empLoaded) empTouchedBeforeLoad = true;
      saveEmployeeDetails();
      updateEntryRateBox();
      renderAll();
    });
  });

  if ($('taMonth')) {
    $('taMonth').addEventListener('change', function () {
      syncContinuationToggleUI();
      onPeriodChange();
      renderAll();
    });
  }
  if ($('taYear')) {
    $('taYear').addEventListener('change', onPeriodChange);
  }
  if ($('taContingent')) {
    $('taContingent').addEventListener('input', scheduleRender);
    $('taContingent').addEventListener('change', renderAll);
  }

  // ---- Date & Sorting Helpers ----
  var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_MAP = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
  };

  function entrySortKey(e) {
    var d = (e.date || '9999-12-31').trim();
    var t = (e.timeLeft || '00:00').trim();
    if (/^\d{1,2}:\d{2}$/.test(t) && t.length === 4) t = '0' + t;
    var typeOrder = e.entryType === 'nontravel' ? '0' : '1';
    return d + ' ' + t + ' ' + typeOrder;
  }

  function getSortedJourneys() {
    return journeys.slice().sort(function (a, b) {
      var ka = entrySortKey(a);
      var kb = entrySortKey(b);
      if (ka < kb) return -1;
      if (ka > kb) return 1;
      return (a._seq || 0) - (b._seq || 0);
    });
  }

  function formatShortSlashDate(isoDate) {
    if (!isoDate) return '';
    var m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    return m[3] + '/' + m[2] + '/' + m[1].slice(-2);
  }

  function formatFullDate(isoDate) {
    if (!isoDate) return '';
    var m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    return m[3] + '-' + m[2] + '-' + m[1];
  }

  function padTwoDigits(val) {
    var n = parseInt(val, 10);
    if (isNaN(n)) return String(val || '').trim();
    return n < 10 && n >= 0 ? ('0' + n) : String(n);
  }

  function calcInclusiveDays(fromIso, toIso) {
    if (!fromIso || !toIso) return 0;
    var p1 = fromIso.split('-').map(Number);
    var p2 = toIso.split('-').map(Number);
    if (p1.length !== 3 || p2.length !== 3) return 0;
    var d1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
    var d2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
    if (d2 < d1) return 0;
    return Math.round((d2 - d1) / 86400000) + 1;
  }

  // ---- Month / Year restriction for journey dates ----
  var APP_MIN_DATE = '2026-01-01';
  var APP_MAX_DATE = '2027-12-31';
  var DATE_INPUT_IDS = ['taJFromDate', 'taJToDate', 'taNTFromDate', 'taNTToDate'];

  function getDateBounds() {
    var monthName = $('taMonth') ? $('taMonth').value.trim() : '';
    var yr = $('taYear') ? parseInt($('taYear').value, 10) : NaN;
    var mIdx = FULL_MONTHS_LIST.indexOf(monthName);
    if (mIdx === -1 || isNaN(yr)) {
      return { min: APP_MIN_DATE, max: APP_MAX_DATE, label: '', isMonth: false };
    }
    var mm = ('0' + (mIdx + 1)).slice(-2);
    var lastDay = new Date(Date.UTC(yr, mIdx + 1, 0)).getUTCDate();
    return {
      min: yr + '-' + mm + '-01',
      max: yr + '-' + mm + '-' + ('0' + lastDay).slice(-2),
      label: monthName + ' ' + yr,
      isMonth: true
    };
  }

  function isDateOutsideBounds(iso, bounds) {
    return !!iso && (iso < bounds.min || iso > bounds.max);
  }

  function entryOutsideBounds(e, bounds) {
    return isDateOutsideBounds(e.date, bounds) || isDateOutsideBounds(e.toDate || e.date, bounds);
  }

  function dateRangeMessage(fieldLabel, bounds) {
    return bounds.isMonth
      ? fieldLabel + ' must be within ' + bounds.label + ' (the month selected in Employee Details).'
      : fieldLabel + ' must be between January 2026 and December 2027.';
  }

  function showDateHint(msg, isErr) {
    var h = $('taDateHint');
    if (!h) return;
    h.textContent = msg;
    h.hidden = !msg;
    h.className = 'hint' + (isErr ? ' err' : '');
  }

  function refreshDateHint() {
    var b = getDateBounds();
    showDateHint(b.isMonth
      ? 'Dates are limited to ' + b.label + ', the month selected in Employee Details.'
      : '', false);
  }

  function applyDateLimits() {
    var b = getDateBounds();
    DATE_INPUT_IDS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.min = b.min;
      el.max = b.max;
    });
    refreshDateHint();
  }

  function clampDateInput(el) {
    var b = getDateBounds();
    if (!isDateOutsideBounds(el.value, b)) return false;
    el.value = '';
    setFieldError(el.id, true);
    showDateHint(b.isMonth
      ? 'That date is outside ' + b.label + ' and was cleared. Choose a date in ' + b.label + '.'
      : 'That date was cleared. Choose a date between January 2026 and December 2027.', true);
    return true;
  }

  function onPeriodChange() {
    applyDateLimits();
    var b = getDateBounds();
    var cleared = 0;
    DATE_INPUT_IDS.forEach(function (id) {
      var el = $(id);
      if (el && isDateOutsideBounds(el.value, b)) {
        el.value = '';
        setFieldError(id, true);
        cleared++;
      }
    });
    if (cleared) {
      showDateHint(cleared + ' date' + (cleared === 1 ? '' : 's') + ' in the entry form ' +
        (cleared === 1 ? 'was' : 'were') + ' outside ' + b.label + ' and cleared. Choose dates in ' + b.label + '.', true);
    }
  }

  // ---- Amount, Rate Formula String & Number to Words (Indian Rupees) ----
  function getEntryDayCount(e) {
    var d = parseFloat(e.daysCount);
    return (!isNaN(d) && d > 0) ? d : 1;
  }

  function isHeadquartersSlab(slabVal) {
    return String(slabVal || '').toLowerCase() === 'hq';
  }

  function isNoTaSlab(slabVal) {
    var s = String(slabVal == null ? '' : slabVal).trim().toLowerCase();
    if (s === 'hq') return true;
    return s !== '' && !isNaN(parseFloat(s)) && parseFloat(s) === 0;
  }

  function computeEntryAmount(e) {
    if (isNoTaSlab(e.slab)) return 0;
    var daily = syncDailyRateFromLevel();
    var pct = parseFloat(e.slab);
    if (isNaN(pct)) pct = 100;
    var days = getEntryDayCount(e);
    return Math.round((daily * (pct / 100) * days) * 100) / 100;
  }

  function formatNumberClean(val) {
    var n = Number(val) || 0;
    return Number.isInteger(n) ? String(n) : n.toFixed(2);
  }

  function buildRateFormulaString(daily, pct, days, amt) {
    return 'Rs. ' + formatNumberClean(daily) + ' × ' + formatNumberClean(pct) + '% × ' + formatNumberClean(days) + ' = ' + formatNumberClean(amt);
  }

  function splitRsPaise(amount) {
    var fixed = (Math.round((Number(amount) || 0) * 100) / 100).toFixed(2);
    var parts = fixed.split('.');
    return { rs: parts[0], p: parts[1] };
  }

  function numberToIndianWords(num) {
    var n = Math.floor(Math.abs(Number(num) || 0));
    if (n === 0) return 'Zero';
    var ones = [
      '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
      'Seventeen', 'Eighteen', 'Nineteen'
    ];
    var tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    function twoDigits(x) {
      if (x < 20) return ones[x];
      var t = Math.floor(x / 10);
      var o = x % 10;
      return tens[t] + (o ? ' ' + ones[o] : '');
    }

    function threeDigits(x) {
      var h = Math.floor(x / 100);
      var rem = x % 100;
      var out = '';
      if (h) out += ones[h] + ' Hundred';
      if (rem) out += (out ? ' ' : '') + twoDigits(rem);
      return out;
    }

    var parts = [];
    var crore = Math.floor(n / 10000000);
    n %= 10000000;
    var lakh = Math.floor(n / 100000);
    n %= 100000;
    var thousand = Math.floor(n / 1000);
    n %= 1000;

    if (crore) parts.push(threeDigits(crore) + ' Crore');
    if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
    if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
    if (n) parts.push(threeDigits(n));
    return parts.join(' ');
  }

  function computeSummary(sortedList) {
    var dailyRate = syncDailyRateFromLevel();
    var c30 = 0, c70 = 0, c100 = 0;
    var amt30 = 0, amt70 = 0, amt100 = 0, amtOther = 0;

    sortedList.forEach(function (e) {
      var amt = computeEntryAmount(e);
      var days = getEntryDayCount(e);
      var slab = String(e.slab || '');
      if (isNoTaSlab(e.slab)) {
        return;
      }
      if (slab === '30') {
        c30 += days;
        amt30 += amt;
      } else if (slab === '70') {
        c70 += days;
        amt70 += amt;
      } else if (slab === '100') {
        c100 += days;
        amt100 += amt;
      } else {
        amtOther += amt;
      }
    });

    var contingent = parseFloat($('taContingent').value) || 0;
    var journalTotal = amt30 + amt70 + amt100 + amtOther;
    var grandTotal = journalTotal + contingent;

    return {
      dailyRate: dailyRate,
      c30: c30, amt30: amt30,
      c70: c70, amt70: amt70,
      c100: c100, amt100: amt100,
      amtOther: amtOther,
      contingent: contingent,
      journalTotal: journalTotal,
      grandTotal: grandTotal
    };
  }

  // ---- Sub-tabs: Travel Entry vs Non-travel Entry ----
  // The form below the two tabs collapses after an entry is added/updated and re-opens when
  // either tab is clicked (or an entry is sent back for editing).
  function setEntryBodyCollapsed(collapsed) {
    entryBodyCollapsed = !!collapsed;
    syncCollapsibleSections();
  }

  function switchEntrySubTab(type) {
    activeEntryType = type === 'nontravel' ? 'nontravel' : 'travel';
    var isTravel = activeEntryType === 'travel';

    $('taSubTabTravel').setAttribute('aria-selected', isTravel ? 'true' : 'false');
    $('taSubTabNonTravel').setAttribute('aria-selected', !isTravel ? 'true' : 'false');

    $('taTravelFields').hidden = !isTravel;
    $('taNonTravelFields').hidden = isTravel;

    if (!editingId) {
      $('taFormModeLabel').textContent = isTravel ? 'New Travel Entry' : 'New Non-travel Entry';
      $('taSaveEntryBtn').textContent = isTravel ? 'Add Travel Entry' : 'Add Non-travel Entry';
    }
    updateEntryRateBox();
  }

  $('taSubTabTravel').addEventListener('click', function () {
    setEntryBodyCollapsed(false);
    if (editingId) resetEntryForm('travel');
    else switchEntrySubTab('travel');
  });

  $('taSubTabNonTravel').addEventListener('click', function () {
    setEntryBodyCollapsed(false);
    if (editingId) resetEntryForm('nontravel');
    else switchEntrySubTab('nontravel');
  });

  function autoFillTravelDays() {
    var fromVal = $('taJFromDate').value;
    var toVal = $('taJToDate').value;
    if (fromVal && toVal) {
      var days = calcInclusiveDays(fromVal, toVal);
      if (days > 0) {
        $('taJDays').value = padTwoDigits(days);
      }
    } else if (fromVal && !$('taJDays').value) {
      $('taJDays').value = '01';
    }
    updateEntryRateBox();
  }

  function autoFillNonTravelDays() {
    var fromVal = $('taNTFromDate').value;
    var toVal = $('taNTToDate').value;
    if (fromVal && toVal) {
      var days = calcInclusiveDays(fromVal, toVal);
      if (days > 0) {
        $('taNTDays').value = padTwoDigits(days);
      }
    } else if (fromVal && !$('taNTDays').value) {
      $('taNTDays').value = '01';
    }
    updateEntryRateBox();
  }

  function onDateFieldChange(el, autoFill) {
    if (!clampDateInput(el)) refreshDateHint();
    autoFill();
  }

  $('taJFromDate').addEventListener('change', function () { onDateFieldChange(this, autoFillTravelDays); });
  $('taJToDate').addEventListener('change', function () { onDateFieldChange(this, autoFillTravelDays); });

  if ($('taJTrain')) {
    $('taJTrain').addEventListener('input', function () {
      scheduleTrainLookup(this.value);
    });
    $('taJTrain').addEventListener('change', function () {
      triggerFiveDigitTrainLookup(this.value);
    });
    $('taJTrain').addEventListener('blur', function () {
      triggerFiveDigitTrainLookup(this.value);
    });
  }

  if ($('taJFromSelect')) {
    $('taJFromSelect').addEventListener('change', function () {
      if ($('taJFrom')) {
        $('taJFrom').value = this.value;
        setFieldError('taJFrom', !this.value.trim());
      }
      syncTimingsFromSelectedStations();
    });
  }

  if ($('taJToSelect')) {
    $('taJToSelect').addEventListener('change', function () {
      if ($('taJTo')) {
        $('taJTo').value = this.value;
        setFieldError('taJTo', !this.value.trim());
      }
      syncTimingsFromSelectedStations();
    });
  }

  if ($('taJManualStnBtn')) {
    $('taJManualStnBtn').addEventListener('click', function () {
      setStationDropdownMode(!routeDropdownMode);
      if (!routeDropdownMode && $('taJFrom')) {
        $('taJFrom').focus();
      }
    });
  }
  $('taJDays').addEventListener('input', updateEntryRateBox);
  $('taJSlab').addEventListener('change', updateEntryRateBox);

  $('taNTFromDate').addEventListener('change', function () { onDateFieldChange(this, autoFillNonTravelDays); });
  $('taNTToDate').addEventListener('change', function () { onDateFieldChange(this, autoFillNonTravelDays); });
  $('taNTDays').addEventListener('input', updateEntryRateBox);
  $('taNTSlab').addEventListener('change', updateEntryRateBox);

  function syncNonTravelObjectLabel() {
    var isHq = isHeadquartersSlab($('taNTSlab').value);
    var lbl = $('taNTObjectLabel');
    if (lbl) lbl.textContent = isHq ? 'Add HQ Location / Type of Leave' : 'Object of Journey';
    $('taNTObject').placeholder = isHq ? 'e.g. At IRITM, Lucknow or On Casual Leave' : 'e.g. OJT at New Delhi';
  }

  function updateEntryRateBox() {
    var daily = syncDailyRateFromLevel();
    syncNonTravelObjectLabel();
    if (activeEntryType === 'nontravel') {
      var slabRawNT = $('taNTSlab').value;
      $('taNTRate').readOnly = true;
      if (isNoTaSlab(slabRawNT)) {
        $('taNTRate').value = 'TA not applicable';
        return;
      }
      var pctNT = parseFloat(slabRawNT);
      if (isNaN(pctNT)) pctNT = 100;
      var daysNT = parseFloat($('taNTDays').value) || 0;
      var amtNT = Math.round((daily * (pctNT / 100) * daysNT) * 100) / 100;
      $('taNTRate').value = daysNT > 0 ? buildRateFormulaString(daily, pctNT, daysNT, amtNT) : '';
    } else {
      var slabRawT = $('taJSlab').value;
      $('taJRate').readOnly = true;
      if (isNoTaSlab(slabRawT)) {
        $('taJRate').value = 'TA not applicable';
        return;
      }
      var pctT = parseFloat(slabRawT);
      if (isNaN(pctT)) pctT = 100;
      var daysT = parseFloat($('taJDays').value) || 0;
      var amtT = Math.round((daily * (pctT / 100) * daysT) * 100) / 100;
      $('taJRate').value = daysT > 0 ? buildRateFormulaString(daily, pctT, daysT, amtT) : '';
    }
  }

  // ---- Reset Form (fills default values) ----
  function resetEntryForm(preserveTabType) {
    editingId = null;
    $('taCancelEditBtn').hidden = true;
    $('taEntryFormBox').classList.remove('is-editing');

    // Travel defaults
    $('taJFromDate').value = '';
    $('taJToDate').value = '';
    $('taJTrain').value = '';
    $('taJLeft').value = '';
    $('taJArr').value = '';
    $('taJFrom').value = '';
    $('taJTo').value = '';
    $('taJKm').value = '';
    $('taJDays').value = '';
    $('taJSlab').value = '100';
    $('taJRate').value = '';
    $('taJObject').value = '';
    setTrainNameDisplay('');
    activeRouteStops = [];
    activeRouteTrainNo = '';
    setStationDropdownMode(false);
    setRouteStatus('', '');

    // Non-travel defaults
    $('taNTFromDate').value = '';
    $('taNTToDate').value = '';
    $('taNTDays').value = '';
    $('taNTSlab').value = '100';
    $('taNTRate').value = '';
    $('taNTObject').value = '';

    clearFieldErrors(TRAVEL_FIELD_IDS);
    clearFieldErrors(NONTRAVEL_FIELD_IDS);
    applyDateLimits();
    switchEntrySubTab(preserveTabType || activeEntryType || 'travel');
  }

  function startEditEntry(id) {
    setEntryBodyCollapsed(false);
    var item = null;
    for (var i = 0; i < journeys.length; i++) {
      if (journeys[i].id === id) { item = journeys[i]; break; }
    }
    if (!item) return;

    editingId = id;
    applyDateLimits();
    var isNT = item.entryType === 'nontravel';
    switchEntrySubTab(isNT ? 'nontravel' : 'travel');

    var labelDate = formatShortSlashDate(item.date) +
      (item.toDate && item.toDate !== item.date ? ' to ' + formatShortSlashDate(item.toDate) : '');

    $('taFormModeLabel').textContent = (isNT ? 'Edit Non-travel Entry' : 'Edit Travel Entry') + ' (' + labelDate + ')';
    $('taSaveEntryBtn').textContent = isNT ? 'Update Non-travel Entry' : 'Update Travel Entry';
    $('taCancelEditBtn').hidden = false;
    $('taEntryFormBox').classList.add('is-editing');

    if (isNT) {
      $('taNTFromDate').value = item.date || '';
      $('taNTToDate').value = item.toDate || item.date || '';
      $('taNTDays').value = item.daysCount ? padTwoDigits(item.daysCount) : '';
      $('taNTSlab').value = item.slab !== undefined ? String(item.slab) : '100';
      $('taNTObject').value = item.object || '';
    } else {
      $('taJFromDate').value = item.date || '';
      $('taJToDate').value = item.toDate || item.date || '';
      $('taJTrain').value = item.train || '';
      $('taJLeft').value = item.timeLeft || '';
      $('taJArr').value = item.timeArr || '';
      $('taJFrom').value = item.from || '';
      $('taJTo').value = item.to || '';
      $('taJKm').value = item.km || '';
      $('taJDays').value = item.daysCount ? padTwoDigits(item.daysCount) : '01';
      $('taJSlab').value = item.slab !== undefined ? String(item.slab) : '100';
      $('taJObject').value = item.object || '';
      if (extractFiveDigitTrainNo(item.train || '')) {
        triggerFiveDigitTrainLookup(item.train || '');
      }
    }
    updateEntryRateBox();

    try {
      $('taEntryFormBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {}
  }

  function deleteEntry(id) {
    journeys = journeys.filter(function (j) { return j.id !== id; });
    if (editingId === id) resetEntryForm();
    renderAll();
  }

  var TRAVEL_FIELD_IDS = [
    'taJFromDate', 'taJToDate', 'taJTrain', 'taJLeft', 'taJArr',
    'taJFrom', 'taJTo', 'taJDays', 'taJSlab', 'taJRate', 'taJObject'
  ];
  var NONTRAVEL_FIELD_IDS = [
    'taNTFromDate', 'taNTToDate', 'taNTDays', 'taNTSlab', 'taNTRate', 'taNTObject'
  ];

  function validateCurrentEntryForm(highlight) {
    var errs = [];
    var shouldHighlight = highlight !== false;

    if (activeEntryType === 'nontravel') {
      var ntFrom = $('taNTFromDate').value.trim();
      var ntTo = $('taNTToDate').value.trim();
      var ntDays = parseFloat($('taNTDays').value);
      var ntSlab = $('taNTSlab').value.trim();
      var ntRate = $('taNTRate').value.trim();
      var ntObj = $('taNTObject').value.trim();

      var ntBounds = getDateBounds();
      var ntFromOut = isDateOutsideBounds(ntFrom, ntBounds);
      var ntToOut = isDateOutsideBounds(ntTo, ntBounds);
      var ntCrossMonth = !ntBounds.isMonth && !!ntFrom && !!ntTo && ntFrom.slice(0, 7) !== ntTo.slice(0, 7);
      var badNtFrom = !ntFrom || ntFromOut;
      var badNtTo = !ntTo || ntToOut || ntCrossMonth || (!!ntFrom && !!ntTo && ntTo < ntFrom);
      var badNtDays = isNaN(ntDays) || ntDays <= 0;
      var badNtSlab = !ntSlab;
      var badNtRate = !ntRate && !isNoTaSlab(ntSlab);
      var badNtObj = !ntObj;

      if (!ntFrom) errs.push('From Date is mandatory for Non-travel Entry.');
      else if (ntFromOut) errs.push(dateRangeMessage('From Date', ntBounds));
      if (!ntTo) errs.push('To Date is mandatory for Non-travel Entry.');
      else if (ntToOut) errs.push(dateRangeMessage('To Date', ntBounds));
      else if (ntFrom && ntTo < ntFrom) errs.push('To Date cannot be earlier than From Date.');
      else if (ntCrossMonth) errs.push('From Date and To Date must be in the same month.');
      if (badNtDays) errs.push('No. Of Days is mandatory and must be greater than 0.');
      if (badNtSlab) errs.push('TA Percentage is mandatory.');
      if (badNtRate) errs.push('Rate / Total amount is mandatory.');
      if (badNtObj) errs.push((isHeadquartersSlab(ntSlab) ? 'HQ Location / Type of Leave' : 'Object of Journey') + ' is mandatory.');

      if (shouldHighlight) {
        setFieldError('taNTFromDate', badNtFrom);
        setFieldError('taNTToDate', badNtTo);
        setFieldError('taNTDays', badNtDays);
        setFieldError('taNTSlab', badNtSlab);
        setFieldError('taNTRate', badNtRate);
        setFieldError('taNTObject', badNtObj);
      }
    } else {
      var jFromDate = $('taJFromDate').value.trim();
      var jToDate = $('taJToDate').value.trim();
      var jTrain = $('taJTrain').value.trim();
      var jLeft = $('taJLeft').value.trim();
      var jArr = $('taJArr').value.trim();
      var jFrom = $('taJFrom').value.trim();
      var jTo = $('taJTo').value.trim();
      var jDays = parseFloat($('taJDays').value);
      var jSlab = $('taJSlab').value.trim();
      var jRate = $('taJRate').value.trim();
      var jObj = $('taJObject').value.trim();

      var jBounds = getDateBounds();
      var jFromOut = isDateOutsideBounds(jFromDate, jBounds);
      var jToOut = isDateOutsideBounds(jToDate, jBounds);
      var jCrossMonth = !jBounds.isMonth && !!jFromDate && !!jToDate && jFromDate.slice(0, 7) !== jToDate.slice(0, 7);
      var badJFromDate = !jFromDate || jFromOut;
      var badJToDate = !jToDate || jToOut || jCrossMonth || (!!jFromDate && !!jToDate && jToDate < jFromDate);
      var badJTrain = !jTrain;
      var badJLeft = !jLeft;
      var badJArr = !jArr;
      var badJFrom = !jFrom;
      var badJTo = !jTo;
      var badJDays = isNaN(jDays) || jDays <= 0;
      var badJSlab = !jSlab;
      var badJRate = !jRate;
      var badJObj = !jObj;

      if (!jFromDate) errs.push('From Date is mandatory for Travel Entry.');
      else if (jFromOut) errs.push(dateRangeMessage('From Date', jBounds));
      if (!jToDate) errs.push('To Date is mandatory for Travel Entry.');
      else if (jToOut) errs.push(dateRangeMessage('To Date', jBounds));
      else if (jFromDate && jToDate < jFromDate) errs.push('To Date cannot be earlier than From Date.');
      else if (jCrossMonth) errs.push('From Date and To Date must be in the same month.');
      if (badJTrain) errs.push('Train No./ Mode is mandatory.');
      if (badJLeft) errs.push('Departure Time is mandatory.');
      if (badJArr) errs.push('Arrival Time is mandatory.');
      if (badJFrom) errs.push('Station From is mandatory.');
      if (badJTo) errs.push('Station To is mandatory.');
      if (badJDays) errs.push('No. Of Days is mandatory and must be greater than 0.');
      if (badJSlab) errs.push('TA Percentage is mandatory.');
      if (badJRate) errs.push('Rate / Total amount is mandatory.');
      if (badJObj) errs.push('Object of Journey is mandatory.');

      if (shouldHighlight) {
        setFieldError('taJFromDate', badJFromDate);
        setFieldError('taJToDate', badJToDate);
        setFieldError('taJTrain', badJTrain);
        setFieldError('taJLeft', badJLeft);
        setFieldError('taJArr', badJArr);
        setFieldError('taJFrom', badJFrom);
        setFieldError('taJTo', badJTo);
        setFieldError('taJDays', badJDays);
        setFieldError('taJSlab', badJSlab);
        setFieldError('taJRate', badJRate);
        setFieldError('taJObject', badJObj);
      }
    }
    return errs;
  }

  $('taSaveEntryBtn').addEventListener('click', function () {
    var errs = validateCurrentEntryForm();
    if (errs.length) {
      showValidationPopup(activeEntryType === 'nontravel' ? 'Non-travel Entry Validation' : 'Travel Entry Validation', errs);
      return;
    }

    var entryData;
    var refDateForMonth = '';

    if (activeEntryType === 'nontravel') {
      var fromDateVal = $('taNTFromDate').value.trim();
      var toDateVal = $('taNTToDate').value.trim() || fromDateVal;
      var daysNum = parseFloat($('taNTDays').value) || calcInclusiveDays(fromDateVal, toDateVal) || 1;
      entryData = {
        id: editingId || ('ta_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
        _seq: journeys.length + 1,
        entryType: 'nontravel',
        date: fromDateVal,
        toDate: toDateVal,
        daysCount: daysNum,
        train: '',
        timeLeft: '',
        timeArr: '',
        from: '',
        to: '',
        km: '',
        dayNight: padTwoDigits(daysNum),
        slab: $('taNTSlab').value,
        object: $('taNTObject').value.trim()
      };
      refDateForMonth = fromDateVal;
    } else {
      var jFromDateVal = $('taJFromDate').value.trim();
      var jToDateVal = $('taJToDate').value.trim() || jFromDateVal;
      var jDaysNum = parseFloat($('taJDays').value) || calcInclusiveDays(jFromDateVal, jToDateVal) || 1;
      entryData = {
        id: editingId || ('ta_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
        _seq: journeys.length + 1,
        entryType: 'travel',
        date: jFromDateVal,
        toDate: jToDateVal,
        daysCount: jDaysNum,
        train: $('taJTrain').value.trim(),
        timeLeft: $('taJLeft').value.trim(),
        timeArr: $('taJArr').value.trim(),
        from: $('taJFrom').value.trim().toUpperCase(),
        to: $('taJTo').value.trim().toUpperCase(),
        km: $('taJKm').value.trim(),
        dayNight: padTwoDigits(jDaysNum),
        slab: $('taJSlab').value,
        object: $('taJObject').value.trim()
      };
      refDateForMonth = jFromDateVal;
    }

    if (editingId) {
      for (var i = 0; i < journeys.length; i++) {
        if (journeys[i].id === editingId) {
          entryData._seq = journeys[i]._seq;
          journeys[i] = entryData;
          break;
        }
      }
    } else {
      journeys.push(entryData);
    }

    if (!$('taMonth').value && /^\d{4}-\d{2}-\d{2}$/.test(refDateForMonth)) {
      var mIdx = parseInt(refDateForMonth.slice(5, 7), 10) - 1;
      var fullMonths = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      if (fullMonths[mIdx]) $('taMonth').value = fullMonths[mIdx];
      var refYear = refDateForMonth.slice(0, 4);
      if (refYear === '2026' || refYear === '2027') $('taYear').value = refYear;
      saveEmployeeDetails();
      applyDateLimits();
    }

    resetEntryForm(activeEntryType);
    renderAll();
    setEntryBodyCollapsed(true);
  });

  $('taCancelEditBtn').addEventListener('click', function () { resetEntryForm(activeEntryType); });
  $('taResetEntryBtn').addEventListener('click', function () { resetEntryForm(activeEntryType); });

  $('taClearAllEntries').addEventListener('click', function () {
    journeys = [];
    resetEntryForm();
    renderAll();
  });

  // ---- Import Entries from Existing TA Bill PDF ----
  function parseTaDateToken(tok, defaultYear, defaultMonthNum) {
    var s = String(tok || '').trim();
    if (!s) return '';
    var m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2})$/);
    if (m) {
      var fullYr = parseInt(m[3], 10) < 70 ? ('20' + ('0' + m[3]).slice(-2)) : ('19' + ('0' + m[3]).slice(-2));
      return fullYr + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (m) {
      return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    m = s.match(/^(\d{1,2})[-\/\s]([A-Za-z]{3,9})[-\/\s](\d{4})$/);
    if (m && MONTH_MAP[m[2].toLowerCase()]) {
      return m[3] + '-' + ('0' + MONTH_MAP[m[2].toLowerCase()]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    m = s.match(/^(\d{1,2})[-\/\s]([A-Za-z]{3,9})$/);
    if (m && MONTH_MAP[m[2].toLowerCase()]) {
      var yr = defaultYear || '2026';
      return yr + '-' + ('0' + MONTH_MAP[m[2].toLowerCase()]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    m = s.match(/^(\d{1,2})[-\/](\d{1,2})$/);
    if (m) {
      var yr3 = defaultYear || '2026';
      return yr3 + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    if (/^\d{1,2}$/.test(s) && defaultMonthNum) {
      var yr4 = defaultYear || '2026';
      return yr4 + '-' + ('0' + defaultMonthNum).slice(-2) + '-' + ('0' + s).slice(-2);
    }
    return '';
  }

  async function extractTaEntriesFromPdf(file) {
    var pdf = await PdfGuard.open(file, 'TA bill PDF');
    var allItems = [];
    var fullText = '';

    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var rawItems = tc.items
        .filter(function (it) { return it && String(it.str || '').trim() !== ''; })
        .map(function (it) {
          var tr = it.transform || [1, 0, 0, 1, 0, 0];
          return {
            str: String(it.str),
            x: Number(tr[4]) || 0,
            y: Number(tr[5]) || 0,
            w: Number(it.width) || 0,
            page: p
          };
        });

      var pageItems = [];
      var byY = rawItems.slice().sort(function (a, b) {
        if (Math.abs(a.y - b.y) > 1.5) return a.y - b.y;
        return a.x - b.x;
      });
      byY.forEach(function (it) {
        var clean = it.str.replace(/\s+/g, ' ').trim();
        if (!clean) return;
        // Only glue together pieces of one text run (same baseline, touching). Items that are
        // merely close (neighbouring table cells / header labels) must stay separate.
        var prev = null;
        for (var k = pageItems.length - 1; k >= 0; k--) {
          var cand = pageItems[k];
          if (Math.abs(cand.y - it.y) <= 1.5) {
            var gapC = it.x - (cand.x + cand.w);
            if (gapC >= -1.5 && gapC <= 2.5) prev = cand;
            break;
          }
        }
        if (prev) {
          var gap = it.x - (prev.x + prev.w);
          var isDatePart = /^[\d\/\-]+$/.test(prev.str) && /^[\d\/\-]+$/.test(clean);
          var needsSpace = !isDatePart && gap > 1.2 && !/[-/:]$/.test(prev.str) && !/^[-/:]/.test(clean);
          prev.str = prev.str + (needsSpace ? ' ' : '') + clean;
          prev.w = Math.max(prev.w, (it.x + it.w) - prev.x);
        } else {
          pageItems.push({
            str: clean,
            x: it.x,
            y: it.y,
            w: it.w || (clean.length * 4.5),
            page: p
          });
        }
      });

      allItems = allItems.concat(pageItems);

      var sorted = pageItems.slice().sort(function (a, b) {
        if (Math.abs(a.y - b.y) > 4.5) return a.y - b.y;
        return a.x - b.x;
      });
      var out = [], lastY = null;
      sorted.forEach(function (it) {
        if (lastY !== null && Math.abs(it.y - lastY) > 4.5) out.push('\n');
        else if (out.length && out[out.length - 1] !== '\n') out.push(' ');
        out.push(it.str);
        lastY = it.y;
      });
      fullText += out.join('') + '\n';
    }

    var detectedYear = ($('taYear') && $('taYear').value.trim()) || '2026';
    var detectedMonthName = '';
    var detectedMonthNum = '';
    var ym = fullText.match(/month\s+([A-Za-z]{3,9})\s+year\s+(\d{4})/i) ||
             fullText.match(/allowance\s+for\s+month\s*([A-Za-z]{3,9})[\s\.\-]*(\d{4})/i);
    if (ym) {
      var mLower = ym[1].toLowerCase();
      if (MONTH_MAP[mLower]) {
        detectedMonthNum = MONTH_MAP[mLower];
        detectedMonthName = FULL_MONTHS_LIST[detectedMonthNum - 1] || '';
      }
      if (ym[2] === '2026' || ym[2] === '2027') detectedYear = ym[2];
    }

    if ($('taMonth') && !$('taMonth').value && detectedMonthName) {
      $('taMonth').value = detectedMonthName;
      syncContinuationToggleUI();
    }

    if (/in\s+continuation\s+of\s+the\s+TA\s+Bill/i.test(fullText)) {
      continuationEnabled = true;
      syncContinuationToggleUI();
    }

    var pdfDailyRate = syncDailyRateFromLevel();
    var rateMatch = fullText.match(/Rs\.?\s*(800|900|1000|1125|1200|1250|1500)\s*[x×*]/i);
    if (rateMatch) pdfDailyRate = parseFloat(rateMatch[1]);

    var extracted = [];
    var skipped = [];

    // Column geometry of the TA Journal table. Defaults match the layout this app prints on A4;
    // when the header labels are found on the page the real positions are used instead.
    var DEFAULT_GEOM = {
      centers: [60.6, 106, 149.6, 193.5, 234.4, 272.3, 310.1, 348],
      objStart: 364.5, rsStart: 452.4, pMid: 510.9
    };
    var geom = null;
    var ANCHOR_RE = /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:\-\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})?$/;
    var END_DATE_RE = /^\-\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/;

    function ctr(it) { return it.x + it.w / 2; }

    function detectGeometry(items) {
      var fromHdrs = items.filter(function (it) { return /^from$/i.test(it.str); });
      if (!fromHdrs.length) return null;
      var fh = fromHdrs.reduce(function (a2, b2) { return b2.v > a2.v ? b2 : a2; });
      var band = items.filter(function (it) { return it.v >= fh.v - 6 && it.v <= fh.v + 34; });
      function find(re) { return band.filter(function (it) { return re.test(it.str); }); }
      function centerOf(list, def) {
        if (!list.length) return def;
        var lo = Math.min.apply(null, list.map(function (it) { return it.x; }));
        var hi = Math.max.apply(null, list.map(function (it) { return it.x + it.w; }));
        return (lo + hi) / 2;
      }
      function rightOf(list, def) {
        return list.length ? Math.max.apply(null, list.map(function (it) { return it.x + it.w; })) : def;
      }
      var d = DEFAULT_GEOM;
      var toList = find(/^to$/i).filter(function (it) { return Math.abs(it.v - fh.v) < 4; });
      var rsList = find(/^Rs\.?$/i).filter(function (it) { return Math.abs(it.v - fh.v) < 4; });
      var pList = find(/^P\.?$/i).filter(function (it) { return Math.abs(it.v - fh.v) < 4; });
      var objList = find(/^Object/i).concat(find(/^Journey$/i));
      var dnList = find(/^Day\/?$/i).concat(find(/^Night$/i));

      var centers = [
        centerOf(find(/^Date$/i), d.centers[0]),
        centerOf(find(/^Train$/i).concat(find(/^no\.$/i)), d.centers[1]),
        centerOf(find(/^left$/i), d.centers[2]),
        centerOf(find(/^arrived$/i), d.centers[3]),
        centerOf([fh], d.centers[4]),
        centerOf(toList, d.centers[5]),
        centerOf(find(/^Kilo-?$/i).concat(find(/^meter$/i)), d.centers[6]),
        centerOf(dnList, d.centers[7])
      ];
      for (var i = 1; i < centers.length; i++) {
        if (!(centers[i] > centers[i - 1] + 5)) return null;
      }
      var objStart = dnList.length ? rightOf(dnList, 360) + 4 : d.objStart;
      var rsLeft = rsList.length ? Math.min.apply(null, rsList.map(function (it) { return it.x; })) : null;
      var rsStart = (objList.length && rsLeft != null) ? (rightOf(objList, 430) + rsLeft) / 2 : d.rsStart;
      var pMid = (rsList.length && pList.length) ? (centerOf(rsList, 481) + centerOf(pList, 541)) / 2 : d.pMid;
      if (!(objStart > centers[7] && rsStart > objStart + 20 && pMid > rsStart)) return null;
      return { centers: centers, objStart: objStart, rsStart: rsStart, pMid: pMid };
    }

    function colOf(it, g) {
      if (it.x >= g.rsStart) return ctr(it) >= g.pMid ? 10 : 9;
      if (it.x >= g.objStart) return 8;
      var cx = ctr(it);
      for (var c = 0; c < 7; c++) {
        if (cx < (g.centers[c] + g.centers[c + 1]) / 2) return c;
      }
      return 7;
    }

    for (var pg = 1; pg <= pdf.numPages; pg++) {
      var pItems = allItems.filter(function (it) { return it.page === pg; });
      if (!pItems.length) continue;

      pItems.forEach(function (it) {
        if (it.x < 130) {
          it.str = it.str.replace(/\s*([\/\-])\s*/g, '$1').trim();
        }
      });

      var anchors = pItems.filter(function (it) {
        return it.x < 130 && !/in\s+continuation/i.test(it.str) && ANCHOR_RE.test(it.str);
      });
      if (!anchors.length) continue;

      // PDF user space normally has y growing upwards; "v" is always "up is larger".
      var totalWordItem = pItems.find(function (it) { return /Total\s*\(in\s*words\)/i.test(it.str); });
      var yIncreasesDown = totalWordItem ? (totalWordItem.y > anchors[0].y) : false; // continuation pages have no Total row; pdf.js space is y-up
      pItems.forEach(function (it) { it.v = yIncreasesDown ? -it.y : it.y; });

      var pageGeom = detectGeometry(pItems);
      if (pageGeom) geom = pageGeom;
      var g = geom || DEFAULT_GEOM;

      var fromHdr = pItems.filter(function (it) { return /^from$/i.test(it.str); })
        .reduce(function (best, it) { return (!best || it.v > best.v) ? it : best; }, null);
      var topV = (pageGeom && fromHdr) ? fromHdr.v - 8 : Infinity;
      var bottomV = totalWordItem ? totalWordItem.v + 9 : -Infinity;

      var rows = anchors.slice().sort(function (a1, b1) { return b1.v - a1.v; })
        .map(function (a1) { return { anc: a1, end: null, cv: a1.v, cols: ['', '', '', '', '', '', '', '', '', '', ''], objLines: [] }; });

      pItems.filter(function (it) { return it.x < 130 && END_DATE_RE.test(it.str); })
        .sort(function (a1, b1) { return b1.v - a1.v; })
        .forEach(function (e) {
          var best = null;
          rows.forEach(function (r) {
            var d = r.anc.v - e.v;
            if (d > 0 && d < 20 && (!best || d < best.d)) best = { r: r, d: d };
          });
          if (best && !best.r.end) best.r.end = e;
        });
      rows.forEach(function (r) { r.cv = r.end ? (r.anc.v + r.end.v) / 2 : r.anc.v; });

      // The "In continuation of ..." banner can be split into several fragments by the PDF
      // reader, so drop every item that sits on the same line as any part of it.
      var contLines = pItems.filter(function (it) { return /continuation/i.test(it.str); })
        .map(function (it) { return it.v; });
      var body = pItems.filter(function (it) {
        if (/in\s+continuation/i.test(it.str)) return false;
        if (/Total\s*\(in\s*words\)|^Summary$/i.test(it.str)) return false;
        for (var cl = 0; cl < contLines.length; cl++) {
          if (Math.abs(it.v - contLines[cl]) <= 3) return false;
        }
        return it.v > bottomV && it.v < topV;
      });
      body.forEach(function (it) { it.col = colOf(it, g); });
      // Date column holds dates only; anything else there is stray text from a neighbouring line.
      body = body.filter(function (it) {
        return it.col !== 0 || /^-?\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?/.test(it.str);
      });

      // Every row prints its No. Of Days on a single line in the vertical middle of the row,
      // which gives a much more accurate row centre than the (one or two line) date cell.
      var dnItems = body.filter(function (it) { return it.col === 7; });
      rows.forEach(function (r) {
        var near = null;
        dnItems.forEach(function (it) {
          var d = Math.abs(it.v - r.cv);
          if (d < 12 && (!near || d < Math.abs(near.v - r.cv))) near = it;
        });
        if (near) r.cv = near.v;
      });
      rows.sort(function (a1, b1) { return b1.v === undefined ? 0 : b1.cv - a1.cv; });

      function nearestRow(it) {
        var best = rows[0], bd = Infinity;
        rows.forEach(function (r) {
          var d = Math.abs(it.v - r.cv);
          if (d < bd) { bd = d; best = r; }
        });
        return best;
      }

      // Object text can span many lines and spill far above/below the row centre, so a plain
      // "nearest row" test mis-assigns it. Split on the biggest vertical gap between two rows.
      var objLines = body.filter(function (it) { return it.col === 8; }).sort(function (a1, b1) { return b1.v - a1.v; });
      var between = rows.map(function () { return []; });
      objLines.forEach(function (it) {
        for (var ri = 0; ri < rows.length; ri++) {
          if (Math.abs(it.v - rows[ri].cv) <= 1.5) { rows[ri].objLines.push(it); return; }
        }
        if (it.v > rows[0].cv) { rows[0].objLines.push(it); return; }
        if (it.v < rows[rows.length - 1].cv) { rows[rows.length - 1].objLines.push(it); return; }
        for (ri = 0; ri < rows.length - 1; ri++) {
          if (it.v < rows[ri].cv && it.v > rows[ri + 1].cv) { between[ri].push(it); return; }
        }
      });
      between.forEach(function (list, ri) {
        if (!list.length) return;
        var seq = [rows[ri].cv].concat(list.map(function (it) { return it.v; }), [rows[ri + 1].cv]);
        var bestK = 0, bestGap = -1;
        for (var k = 0; k < seq.length - 1; k++) {
          var gp = seq[k] - seq[k + 1];
          if (gp > bestGap + 0.01) { bestGap = gp; bestK = k; }
        }
        list.forEach(function (it, j) {
          (j + 1 <= bestK ? rows[ri] : rows[ri + 1]).objLines.push(it);
        });
      });

      body.filter(function (it) { return it.col !== 8; })
        .sort(function (a1, b1) {
          if (Math.abs(a1.v - b1.v) > 2.5) return b1.v - a1.v;
          return a1.x - b1.x;
        })
        .forEach(function (it) {
          var r = nearestRow(it);
          r.cols[it.col] = (r.cols[it.col] ? r.cols[it.col] + ' ' : '') + it.str;
        });
      rows.forEach(function (r) {
        r.objLines.sort(function (a1, b1) { return b1.v - a1.v; });
        r.cols[8] = r.objLines.map(function (it) { return it.str; }).join(' ');
      });

      rows.sort(function (a1, b1) { return b1.cv - a1.cv; });

      for (var idx = 0; idx < rows.length; idx++) {
        var cols = rows[idx].cols;

        var rawDate = cols[0].replace(/\s+/g, '').trim();
        if (!rawDate) continue;

        var isoDate = '';
        var isoToDate = '';
        var dateToks = rawDate.match(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g) || [];
        if (dateToks.length) {
          isoDate = parseTaDateToken(dateToks[0], detectedYear, detectedMonthNum);
          if (dateToks[1]) isoToDate = parseTaDateToken(dateToks[1], detectedYear, detectedMonthNum);
        }
        if (!isoDate) { skipped.push(rows[idx].anc.str); continue; }

        var hasContent = cols[1] || cols[2] || cols[3] || cols[4] || cols[5] || cols[7] || cols[8] || cols[9];
        if (!hasContent) { skipped.push(rows[idx].anc.str); continue; }

        var isNonTravel = !cols[1] && !cols[2] && !cols[3] && !cols[4] && !cols[5];

        var dnDays = parseFloat((cols[7] || '').replace(/[^\d.]/g, ''));
        if (isNaN(dnDays) || dnDays <= 0) {
          dnDays = (isoToDate ? calcInclusiveDays(isoDate, isoToDate) : 1) || 1;
        }

        var rateColText = (cols[9] || '').trim();
        var eqMatch = rateColText.match(/=\s*([\d.]+)/);
        var rsVal = eqMatch
          ? parseFloat(eqMatch[1])
          : parseFloat(rateColText.replace(/[^\d.]/g, ''));
        var pVal = parseFloat((cols[10] || '').replace(/[^\d.]/g, ''));
        var totalAmt = (!isNaN(rsVal) ? rsVal : 0) + (!isNaN(pVal) ? pVal / 100 : 0);

        var slab = '100';
        var pctInFormula = rateColText.match(/(\d+(?:\.\d+)?)\s*%/);
        if (pctInFormula) {
          var pNum = parseFloat(pctInFormula[1]);
          if (pNum === 0) slab = '0';
          else if (pNum === 30) slab = '30';
          else if (pNum === 70) slab = '70';
          else if (pNum === 100) slab = '100';
        } else if (isNonTravel && !rateColText) {
          slab = 'hq';
        } else if (totalAmt === 0 && !isNonTravel) {
          slab = '0';
        } else if (pdfDailyRate > 0 && dnDays > 0) {
          var perDay = totalAmt / dnDays;
          var ratio = Math.round((perDay / pdfDailyRate) * 100);
          if (ratio === 100 || ratio === 70 || ratio === 30 || ratio === 0) {
            slab = String(ratio);
          }
        }

        extracted.push({
          id: 'ta_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          _seq: journeys.length + extracted.length + 1,
          entryType: isNonTravel ? 'nontravel' : 'travel',
          date: isoDate,
          toDate: isoToDate || isoDate,
          daysCount: dnDays,
          train: isNonTravel ? '' : (cols[1] || '').replace(/\s+/g, ' ').trim(),
          timeLeft: isNonTravel ? '' : (cols[2] || '').replace(/\s+/g, '').trim(),
          timeArr: isNonTravel ? '' : (cols[3] || '').replace(/\s+/g, '').trim(),
          from: isNonTravel ? '' : (cols[4] || '').replace(/\s+/g, '').trim().toUpperCase(),
          to: isNonTravel ? '' : (cols[5] || '').replace(/\s+/g, '').trim().toUpperCase(),
          km: isNonTravel ? '' : (cols[6] || '').replace(/[^\d.]/g, ''),
          dayNight: padTwoDigits(dnDays),
          slab: slab,
          object: (cols[8] || '').replace(/\s+/g, ' ').trim()
        });
      }
    }

    extracted.skipped = skipped;
    return extracted;
  }

  $('taImportPdf').addEventListener('change', async function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var row = $('taPdfStatusRow');
    var chip = $('taPdfChip');
    row.hidden = false;
    chip.textContent = 'Reading ' + file.name + '…';
    chip.className = 'chip';

    try {
      var imported = await extractTaEntriesFromPdf(file);
      if (!imported.length && imported.skipped && imported.skipped.length) {
        chip.textContent = 'Could not read any rows (dated ' + imported.skipped.join(', ') + ').';
        chip.className = 'chip warn';
      } else if (!imported.length) {
        chip.textContent = 'No journey rows found in this PDF. Check that it follows the TA Journal format.';
        chip.className = 'chip warn';
      } else {
        journeys = journeys.concat(imported);
        var skippedRows = imported.skipped || [];
        chip.textContent = 'Imported ' + imported.length + ' entr' + (imported.length === 1 ? 'y' : 'ies') + ' from ' + file.name +
          (skippedRows.length ? '. Could not read ' + skippedRows.length + ' row' + (skippedRows.length === 1 ? '' : 's') +
            ' (dated ' + skippedRows.join(', ') + ') — please add ' + (skippedRows.length === 1 ? 'it' : 'them') + ' manually.' : '');
        chip.className = skippedRows.length ? 'chip warn' : 'chip ok';
        renderAll();
      }
    } catch (err) {
      chip.textContent = err && err.message ? err.message : 'Could not read TA bill PDF.';
      chip.className = 'chip bad';
    }
    this.value = '';
  });

  $('taClearPdf').addEventListener('click', function () {
    $('taPdfStatusRow').hidden = true;
  });

  // ---- Render Entry List, Summary & Official Northern Railway TA Journal Preview ----
  function renderEntriesList(sortedList) {
    var box = $('taEntriesList');
    var countChip = $('taCountChip');
    var clearAllBtn = $('taClearAllEntries');

    countChip.textContent = sortedList.length + ' entr' + (sortedList.length === 1 ? 'y' : 'ies');
    clearAllBtn.hidden = sortedList.length === 0;

    if (!sortedList.length) {
      box.innerHTML = '<p class="hint">No entries added yet.</p>';
      return;
    }

    box.innerHTML = '';
    sortedList.forEach(function (e, idx) {
      var amt = computeEntryAmount(e);
      var daily = syncDailyRateFromLevel();
      var pct = parseFloat(e.slab);
      if (isNaN(pct)) pct = 100;
      var days = getEntryDayCount(e);
      var calcFormula = buildRateFormulaString(daily, pct, days, amt);
      var isNT = e.entryType === 'nontravel';

      var card = document.createElement('div');
      card.className = 'ta-entry-item' + (editingId === e.id ? ' is-active' : '');

      var top = document.createElement('div');
      top.className = 'ta-entry-top';

      var title = document.createElement('div');
      title.className = 'ta-entry-title';

      var dateRangeStr = formatShortSlashDate(e.date) +
        (e.toDate && e.toDate !== e.date ? ' – ' + formatShortSlashDate(e.toDate) : '');

      if (isNT) {
        title.innerHTML = '<span class="mono">#' + (idx + 1) + ' &middot; ' + esc(dateRangeStr) + '</span> &nbsp;<strong>' + (isHeadquartersSlab(e.slab) ? 'At HQ / On Leave' : 'Non-travel') + ' (' + esc(padTwoDigits(days)) + ' day' + (days === 1 ? '' : 's') + ')</strong>';
      } else {
        var routeLabel = (e.from || '—') + ' → ' + (e.to || '—');
        title.innerHTML = '<span class="mono">#' + (idx + 1) + ' &middot; ' + esc(dateRangeStr) + '</span> &nbsp;<strong>' + esc(routeLabel) + '</strong>';
      }

      var badge = document.createElement('span');
      badge.className = 'chip ok';
      badge.textContent = isNoTaSlab(e.slab) ? 'TA not applicable' : calcFormula;

      top.appendChild(title);
      top.appendChild(badge);
      card.appendChild(top);

      var metaBits = ['No. Of Days: ' + padTwoDigits(days)];
      if (!isNT) {
        if (e.train) metaBits.push('Train/Mode: ' + e.train);
        if (e.timeLeft || e.timeArr) metaBits.push((e.timeLeft || '--:--') + ' to ' + (e.timeArr || '--:--'));
        if (e.km) metaBits.push(e.km + ' km');
      }
      if (e.object) metaBits.push(e.object);

      if (metaBits.length) {
        var sub = document.createElement('div');
        sub.className = 'hint';
        sub.textContent = metaBits.join(' · ');
        card.appendChild(sub);
      }

      var btns = document.createElement('div');
      btns.className = 'ta-entry-actions';

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'linkbtn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () { startEditEntry(e.id); });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'linkbtn ta-del-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function () { deleteEntry(e.id); });

      btns.appendChild(editBtn);
      btns.appendChild(delBtn);
      card.appendChild(btns);
      box.appendChild(card);
    });
  }

  function renderSummaryCards(sum) {
    var box = $('taSummaryBox');
    box.innerHTML =
      '<div class="ta-stat"><small>30% Days</small><strong>' + sum.c30 + '</strong><span>Rs. ' + sum.amt30.toFixed(2) + '</span></div>' +
      '<div class="ta-stat"><small>70% Days</small><strong>' + sum.c70 + '</strong><span>Rs. ' + sum.amt70.toFixed(2) + '</span></div>' +
      '<div class="ta-stat"><small>100% Days</small><strong>' + sum.c100 + '</strong><span>Rs. ' + sum.amt100.toFixed(2) + '</span></div>' +
      '<div class="ta-stat total"><small>Total Claim</small><strong>Rs. ' + sum.grandTotal.toFixed(2) + '</strong><span>Incl. Contingent Rs. ' + sum.contingent.toFixed(2) + '</span></div>';
  }

  function buildJournalTableHeader() {
    return (
      '<thead>' +
        '<tr>' +
          '<th rowspan="2" style="width:48pt;">Month<br>&amp;<br>Date</th>' +
          '<th rowspan="2" style="width:43pt;">Train<br>no.</th>' +
          '<th rowspan="2" style="width:44pt;">Time<br>left</th>' +
          '<th rowspan="2" style="width:44pt;">Time<br>arrived</th>' +
          '<th colspan="2" style="width:76pt;">Station</th>' +
          '<th rowspan="2" style="width:38pt;">Kilo-<br>meter</th>' +
          '<th rowspan="2" style="width:38pt;">Day/<br>Night</th>' +
          '<th rowspan="2" style="width:85pt;">Object of<br>Journey</th>' +
          '<th colspan="2" style="width:119pt;">Rate</th>' +
        '</tr>' +
        '<tr>' +
          '<th style="width:38pt;">from</th>' +
          '<th style="width:38pt;">to</th>' +
          '<th style="width:93pt;">Rs.</th>' +
          '<th style="width:26pt;">P.</th>' +
        '</tr>' +
      '</thead>'
    );
  }

  function hwCell(contentHtml, extraClass) {
    var cls = 'ta-handwritten' + (extraClass ? ' ' + extraClass : '');
    return '<td class="' + cls + '">' + contentHtml + '</td>';
  }

  function fillSpan(rawVal, fallbackDots) {
    var trimmed = String(rawVal == null ? '' : rawVal).trim();
    if (trimmed) {
      return '<span class="ta-fill is-filled ta-handwritten">' + esc(trimmed) + '</span>';
    }
    return '<span class="ta-fill">' + esc(fallbackDots) + '</span>';
  }

  function buildJournalRowHtml(e) {
    var amt = computeEntryAmount(e);
    var rp = splitRsPaise(amt);
    var daily = syncDailyRateFromLevel();
    var pct = parseFloat(e.slab);
    if (isNaN(pct)) pct = 100;
    var days = getEntryDayCount(e);
    var noTa = isNoTaSlab(e.slab);
    var rateCellText = noTa ? '' : buildRateFormulaString(daily, pct, days, amt);
    var daysLabel = padTwoDigits(days);

    var fromStr = formatShortSlashDate(e.date);
    var toStr = e.toDate ? formatShortSlashDate(e.toDate) : '';
    var dateCellHtml = toStr && toStr !== fromStr
      ? (esc(fromStr) + '<br>-' + esc(toStr))
      : esc(fromStr);

    if (e.entryType === 'nontravel') {
      return (
        '<tr>' +
          hwCell(dateCellHtml, 'ta-date-cell') +
          '<td></td>' +
          '<td></td>' +
          '<td></td>' +
          '<td></td>' +
          '<td></td>' +
          '<td></td>' +
          hwCell(esc(daysLabel), '') +
          hwCell(esc(e.object), 'ta-obj-cell') +
          (noTa ? '<td></td>' : hwCell(esc(rateCellText), 'ta-rate-formula-cell')) +
          (noTa ? '<td></td>' : hwCell(esc(rp.p), 'ta-num-cell')) +
        '</tr>'
      );
    }

    return (
      '<tr>' +
        hwCell(dateCellHtml, 'ta-date-cell') +
        (e.train ? hwCell(esc(e.train), '') : '<td></td>') +
        (e.timeLeft ? hwCell(esc(e.timeLeft), '') : '<td></td>') +
        (e.timeArr ? hwCell(esc(e.timeArr), '') : '<td></td>') +
        (e.from ? hwCell(esc(e.from), '') : '<td></td>') +
        (e.to ? hwCell(esc(e.to), '') : '<td></td>') +
        (e.km ? hwCell(esc(e.km), '') : '<td></td>') +
        hwCell(esc(daysLabel), '') +
        (e.object ? hwCell(esc(e.object), 'ta-obj-cell') : '<td class="ta-obj-cell"></td>') +
        (noTa ? '<td></td>' : hwCell(esc(rateCellText), 'ta-rate-formula-cell')) +
        (noTa ? '<td></td>' : hwCell(esc(rp.p), 'ta-num-cell')) +
      '</tr>'
    );
  }

  function buildEmptyRowHtml() {
    return '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
  }

  var continuationEnabled = false;

  var FULL_MONTHS_LIST = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  function getPreviousMonthYear() {
    var selMonth = $('taMonth') ? $('taMonth').value.trim() : '';
    var selYearRaw = $('taYear') ? $('taYear').value.trim() : '';
    var parsedYear = parseInt(selYearRaw, 10);
    var hasYear = !isNaN(parsedYear);
    var yrDisplay = hasYear ? String(parsedYear) : 'Year';

    var idx = FULL_MONTHS_LIST.indexOf(selMonth);
    if (idx === -1) {
      return { month: 'Previous', year: yrDisplay };
    }
    var prevIdx = (idx + 11) % 12;
    var prevYear = hasYear ? (idx === 0 ? String(parsedYear - 1) : String(parsedYear)) : 'Year';
    return { month: FULL_MONTHS_LIST[prevIdx], year: prevYear };
  }

  function getContinuationLineText() {
    var prev = getPreviousMonthYear();
    return 'In continuation of the TA Bill of ' + prev.month + ', ' + prev.year;
  }

  function syncContinuationToggleUI() {
    var btn = $('taContToggleBtn');
    var box = $('taContToggleBox');
    var pill = $('taContPill');
    var lbl = $('taContPrevMonthYearLabel');
    var prev = getPreviousMonthYear();

    if (lbl) lbl.textContent = prev.month + ', ' + prev.year;
    if (btn) btn.setAttribute('aria-pressed', continuationEnabled ? 'true' : 'false');
    if (box) box.classList.toggle('is-active', !!continuationEnabled);
    if (pill) pill.textContent = continuationEnabled ? 'ON' : 'OFF';
  }

  if ($('taContToggleBtn')) {
    $('taContToggleBtn').addEventListener('click', function () {
      continuationEnabled = !continuationEnabled;
      syncContinuationToggleUI();
      renderAll();
    });
  }

  function renderPaperPreview(sortedList, sum) {
    var paper = $('taPaperPreview');
    var railway = $('taRailway').value.trim() || 'Northern Railway (NR)';
    var deptRaw = $('taDept').value.trim();
    var pfNoRaw = $('taPfNo').value.trim();
    var hrmsRaw = $('taHrmsId') ? $('taHrmsId').value.trim() : '';
    var billUnitRaw = $('taBillUnit').value.trim();
    var hqRaw = $('taHq').value.trim();
    var empNameRaw = $('taName').value.trim();
    var monthRaw = $('taMonth').value.trim();
    var yearRaw = $('taYear').value.trim();
    var desigRaw = $('taDesignation').value.trim();
    var payRaw = $('taPay').value.trim();
    var levelRaw = $('taLevel').value.trim();
    var doaRaw = $('taDoa').value.trim() ? formatFullDate($('taDoa').value.trim()) : '';
    var rulesRaw = $('taRules').value.trim();
    var mode = $('taTravelMode').value || 'Rail';

    syncContinuationToggleUI();

    var minRows = 15;
    var t1Body = '';
    var usedRows = 0;

    if (continuationEnabled) {
      t1Body += '<tr><td colspan="11" class="ta-cont-merged-cell ta-handwritten">' + esc(getContinuationLineText()) + '</td></tr>';
      usedRows += 1;
    }

    for (var i = 0; i < sortedList.length; i++) {
      t1Body += buildJournalRowHtml(sortedList[i]);
      usedRows += 1;
    }

    for (var bIdx = usedRows; bIdx < minRows; bIdx++) {
      t1Body += buildEmptyRowHtml();
    }

    var journalRp = splitRsPaise(sum.journalTotal);
    var grandRp = splitRsPaise(sum.grandTotal);
    var wordsStr = numberToIndianWords(sum.grandTotal);

    t1Body +=
      '<tr class="ta-total-row">' +
        '<td colspan="9" class="ta-words-cell">Total (in words):- ( <span class="ta-handwritten">Rupees ' + esc(wordsStr) + '</span> ) only</td>' +
        '<td class="ta-num-cell ta-handwritten">Rs. ' + esc(journalRp.rs) + '</td>' +
        '<td class="ta-num-cell ta-handwritten">' + esc(journalRp.p) + '</td>' +
      '</tr>';

    var row30Calc = sum.c30 ? ('Rs. ' + sum.dailyRate + ' &times; 30% &times; ' + sum.c30 + ' = ' + sum.amt30.toFixed(2)) : 'Rs. 0.00';
    var row70Calc = sum.c70 ? ('Rs. ' + sum.dailyRate + ' &times; 70% &times; ' + sum.c70 + ' = ' + sum.amt70.toFixed(2)) : 'Rs. 0.00';
    var row100Calc = sum.c100 ? ('Rs. ' + sum.dailyRate + ' &times; 100% &times; ' + sum.c100 + ' = ' + sum.amt100.toFixed(2)) : 'Rs. 0.00';

    var summaryAndCertHtml =
      '<div class="ta-summary-keep">' +
        '<div class="ta-summary-heading">Summary</div>' +
        '<table class="ta-summary-tbl">' +
          '<thead>' +
            '<tr>' +
              '<th style="width:184pt;">Percentage</th>' +
              '<th style="width:170pt;">No. of total days</th>' +
              '<th style="width:181pt;">Rate of TA &times; Days = Amount</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' +
            '<tr>' +
              '<td>30%</td>' +
              '<td class="ta-handwritten">' + sum.c30 + '</td>' +
              '<td class="ta-handwritten">' + row30Calc + '</td>' +
            '</tr>' +
            '<tr>' +
              '<td>70%</td>' +
              '<td class="ta-handwritten">' + sum.c70 + '</td>' +
              '<td class="ta-handwritten">' + row70Calc + '</td>' +
            '</tr>' +
            '<tr>' +
              '<td>100%</td>' +
              '<td class="ta-handwritten">' + sum.c100 + '</td>' +
              '<td class="ta-handwritten">' + row100Calc + '</td>' +
            '</tr>' +
            '<tr>' +
              '<td colspan="2">Total Contingent Amount:-</td>' +
              '<td class="ta-handwritten">Rs. ' + sum.contingent.toFixed(2) + '</td>' +
            '</tr>' +
            '<tr>' +
              '<td colspan="2"><strong>Total Amount Rs. ( <span class="ta-handwritten">Rupees ' + esc(wordsStr) + '</span> )</strong></td>' +
              '<td class="ta-handwritten"><strong>Rs. ' + grandRp.rs + '.' + grandRp.p + '</strong></td>' +
            '</tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +

      '<div class="ta-cert-block">' +
        '<p><strong>It is certified that-</strong></p>' +
        '<ol>' +
          '<li>The T.A claimed by me has not been claimed before and will not be claimed hereafter.</li>' +
          '<li>Conveyance charges claimed have actually been spent by me and according to local municipal rates.</li>' +
          '<li>Cheapest mode of conveyance was utilized.</li>' +
          '<li>The journey performed by road for which conveyance has been claimed was over 1.6 km.</li>' +
        '</ol>' +
        '<div class="ta-sig-right' + (taSignatureUrl ? ' has-sig' : '') + '">' +
          (taSignatureUrl ? '<img class="ta-sig-img" alt="Signature" src="' + taSignatureUrl + '">' : '') +
          '<div class="ta-sig-line">..................................................</div>' +
          '<div>Signature of Officer Claiming T.A.</div>' +
        '</div>' +
        '<p class="ta-duty-cert">' +
          'I hereby certify that Sh. ' + fillSpan(empNameRaw, '............................................') + ' was absent on duty from his head ' +
          'quarter station during the period charged for in the bill on Railway business and that the officer performed the ' +
          'journey by <span class="ta-handwritten">' + esc(mode) + '</span> and was allowed/not allowed free Pass of locomotion at the expense of ' +
          'Government local fund of Indian State.' +
        '</p>' +
        '<div class="ta-bottom-sigs">' +
          '<div>' +
            '<div>Countersigned</div>' +
            '<div style="margin-top:38pt;">Controlling Officer</div>' +
          '</div>' +
          '<div style="text-align:center;">' +
            '<div class="ta-sig-line">..................................................</div>' +
            '<div>Signature of Head of the Office</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    paper.innerHTML =
      '<div class="ta-a4-page ta-flow-doc">' +
        '<div class="ta-doc-header">' +
          '<div class="ta-hrms-line">HRMS ID - ' + fillSpan(hrmsRaw, '............') + '</div>' +
          '<div class="ta-doc-title">' + esc(railway) + '</div>' +
          '<div class="ta-doc-subtitle">Travelling Allowance Journal</div>' +
          '<p class="ta-meta-line">Dept. ' + fillSpan(deptRaw, '....................') + ' &nbsp;PF NO. ' + fillSpan(pfNoRaw, '....................') + ' &nbsp;BILL UNIT NO. ' + fillSpan(billUnitRaw, '................') + ' &nbsp;Headquarters- ' + fillSpan(hqRaw, '..........') + '</p>' +
          '<p class="ta-meta-line">Journal of duties performed by ' + fillSpan(empNameRaw, '............................................') + ' for which allowance for month ' + fillSpan(monthRaw, '..........') + ' year ' + fillSpan(yearRaw, '......') + ' is claimed.</p>' +
          '<p class="ta-meta-line">Designation ' + fillSpan(desigRaw, '................') + ' &nbsp;Pay ' + fillSpan(payRaw, '............') + ' in Level - ' + fillSpan(levelRaw, '....') + ' of 7th CPC. &nbsp;Date of Appointment ' + fillSpan(doaRaw, '..............') + '</p>' +
          '<p class="ta-meta-line">Rules by which governed ' + fillSpan(rulesRaw, '........................................') + '</p>' +
        '</div>' +
        '<table class="ta-journal-tbl">' +
          buildJournalTableHeader() +
          '<tbody>' + t1Body + '</tbody>' +
        '</table>' +
        summaryAndCertHtml +
        '<div class="ta-pto-footer">PTO...</div>' +
      '</div>';
  }

  // Typing in a field only schedules a refresh: one rebuild after the user pauses, instead of one per
  // keystroke. Anything that commits data (add/save/print/download/blur) calls renderAll() directly,
  // which also cancels a pending refresh.
  var renderTimer = null;
  var RENDER_DEBOUNCE_MS = 250;
  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(function () { renderTimer = null; renderAll(); }, RENDER_DEBOUNCE_MS);
  }

  function renderAll() {
    if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
    var sorted = getSortedJourneys();
    var sum = computeSummary(sorted);
    renderEntriesList(sorted);
    renderSummaryCards(sum);
    renderPaperPreview(sorted, sum);
    syncCollapsibleSections();
  }

  // ---- Toggle Preview Visibility ----
  $('taPreviewToggleBtn').addEventListener('click', function () {
    previewVisible = !previewVisible;
    $('taPreviewCard').hidden = !previewVisible;
    this.textContent = previewVisible ? 'Hide TA Bill Preview' : 'Show TA Bill Preview';
    this.setAttribute('aria-expanded', String(previewVisible));
  });

  // ---- Download as PDF (Strictly checks all mandatory fields before downloading) ----
  $('taDownloadPdfBtn').addEventListener('click', function () {
    var errors = validateEmployeeDetails();
    if (!journeys.length) {
      errors.push('At least one journey entry is mandatory before downloading the TA bill PDF.');
    }

    if (errors.length) {
      showValidationPopup('Cannot Download TA Bill PDF', errors);
      return;
    }

    var wasHidden = !previewVisible;
    if (wasHidden) {
      previewVisible = true;
      $('taPreviewCard').hidden = false;
      $('taPreviewToggleBtn').textContent = 'Hide TA Bill Preview';
      $('taPreviewToggleBtn').setAttribute('aria-expanded', 'true');
    }

    renderAll();

    var month = $('taMonth').value.trim() || 'TA';
    var year = $('taYear').value.trim() || '2026';
    var docTitle = ('TA_Journal_' + month + '_' + year).replace(/\s+/g, '_');
    var prevTitle = document.title;

    function triggerSamePagePrint() {
      var printStage = document.getElementById('taPrintStage');
      if (!printStage) {
        printStage = document.createElement('div');
        printStage.id = 'taPrintStage';
        document.body.appendChild(printStage);
      }
      printStage.innerHTML = $('taPaperPreview').innerHTML;
      document.body.classList.add('ta-printing-bill');
      document.title = docTitle;

      var cleaned = false;
      function cleanupPrint() {
        if (cleaned) return;
        cleaned = true;
        document.body.classList.remove('ta-printing-bill');
        document.title = prevTitle;
        if (printStage && printStage.parentNode) {
          printStage.innerHTML = '';
        }
        window.removeEventListener('afterprint', cleanupPrint);
      }

      window.addEventListener('afterprint', cleanupPrint);
      window.print();
      setTimeout(cleanupPrint, 1200);
    }

    var printWin = null;
    try {
      printWin = window.open('', '_blank', 'width=900,height=700');
    } catch (e) {
      printWin = null;
    }

    if (!printWin || !printWin.document) {
      triggerSamePagePrint();
      return;
    }

    var paperHtml = $('taPaperPreview').innerHTML;
    var printCss =
      '@page { size: A4 portrait; margin: 12mm 9mm 14mm 12.7mm; @bottom-right { content: "PTO..."; font-family: "Times New Roman", Times, serif; font-size: 9pt; } }' +
      '@page :nth(2) { @bottom-right { content: ""; } }' +
      '@page :nth(3) { @bottom-right { content: ""; } }' +
      '* { box-sizing: border-box; }' +
      'body { margin: 0; padding: 0; background: #fff; color: #000; font-family: "Times New Roman", Times, serif; font-size: 10.5pt; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
      '.ta-a4-page { width: 100%; background: #fff; color: #000; position: relative; }' +
      '.ta-doc-header { margin-bottom: 8pt; }' +
      '.ta-hrms-line { text-align: right; font-size: 10pt; font-weight: 700; margin-bottom: 2pt; }' +
      '.ta-doc-title { text-align: center; font-size: 13pt; font-weight: 700; }' +
      '.ta-doc-subtitle { text-align: center; font-size: 11.5pt; font-weight: 700; margin-bottom: 6pt; }' +
      '.ta-meta-line { margin: 3pt 0; font-size: 10.5pt; }' +
      '.ta-fill { font-weight: 700; border-bottom: 1px dotted #000; padding: 0 3pt; }' +
      '.ta-handwritten, .ta-fill.is-filled, table.ta-journal-tbl td.ta-handwritten, table.ta-summary-tbl td.ta-handwritten, table.ta-journal-tbl tr.ta-total-row td .ta-handwritten { font-family: "Caveat", "Kalam", "Segoe Print", "Bradley Hand", cursive !important; color: #143d99 !important; font-weight: 600 !important; letter-spacing: 0.25pt; }' +
      '.ta-fill.is-filled { font-size: 12pt; padding: 0 4pt; }' +
      'table.ta-journal-tbl td.ta-handwritten { font-size: 11.2pt; line-height: 1.08; }' +
      'table.ta-journal-tbl td.ta-handwritten.ta-date-cell { font-size: 10.4pt; line-height: 1.05; }' +
      'table.ta-journal-tbl td.ta-handwritten.ta-obj-cell { font-size: 11pt; line-height: 1.1; }' +
      'table.ta-journal-tbl td.ta-handwritten.ta-rate-formula-cell { font-size: 10pt; line-height: 1.05; }' +
      'table.ta-summary-tbl td.ta-handwritten { font-size: 11.5pt; }' +
      'table.ta-journal-tbl, table.ta-summary-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9pt; }' +
      'table.ta-journal-tbl thead { display: table-header-group; }' +
      'table.ta-journal-tbl tr { page-break-inside: avoid; break-inside: avoid; }' +
      'table.ta-journal-tbl th, table.ta-journal-tbl td, table.ta-summary-tbl th, table.ta-summary-tbl td { border: 0.75pt solid #000; padding: 2pt 3pt; text-align: center; vertical-align: middle; word-wrap: break-word; }' +
      'table.ta-journal-tbl td { height: 18pt; }' +
      'table.ta-journal-tbl td.ta-cont-merged-cell { text-align: left !important; padding: 3pt 6pt 3pt 14pt !important; }' +
      'table.ta-journal-tbl td.ta-date-cell { font-size: 8.2pt; line-height: 1.15; }' +
      'table.ta-journal-tbl td.ta-obj-cell { text-align: left; font-size: 8.4pt; }' +
      'table.ta-journal-tbl td.ta-rate-formula-cell { text-align: right; font-size: 7.6pt; line-height: 1.15; }' +
      'table.ta-journal-tbl td.ta-num-cell { text-align: right; }' +
      'table.ta-journal-tbl tr.ta-total-row td.ta-words-cell { text-align: left; font-size: 9.5pt; padding-left: 5pt; }' +
      '.ta-summary-keep { page-break-inside: avoid; break-inside: avoid; margin-top: 8pt; }' +
      '.ta-summary-heading { text-align: center; font-weight: 700; font-size: 10.5pt; margin: 4pt 0 3pt; }' +
      'table.ta-summary-tbl td, table.ta-summary-tbl th { height: 15pt; font-size: 9.5pt; }' +
      '.ta-cert-block { margin-top: 9pt; font-size: 9.8pt; line-height: 1.35; page-break-inside: avoid; break-inside: avoid; }' +
      '.ta-cert-block p { margin: 4pt 0; }' +
      '.ta-cert-block ol { margin: 4pt 0 8pt; padding-left: 18pt; }' +
      '.ta-cert-block li { margin-bottom: 2pt; }' +
      '.ta-sig-right { text-align: right; margin: 14pt 0 10pt; }' +
      '.ta-sig-line { letter-spacing: 0.5pt; }' +
      '.ta-sig-right.has-sig { margin-top: 4pt; }' +
      '.ta-sig-img { display: block; margin: 0 8pt -13pt auto; height: 34pt; max-width: 120pt; width: auto; position: relative; z-index: 1; object-fit: contain; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
      '.ta-duty-cert { text-align: justify; margin: 8pt 0; }' +
      '.ta-bottom-sigs { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 14pt; }' +
      '.ta-pto-footer { display: none; }';

    try {
      printWin.document.open();
      printWin.document.write(
        '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(docTitle) + '</title>' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=Kalam:wght@400;700&display=swap">' +
        '<style>' + printCss + '</style></head><body>' +
        paperHtml +
        '</body></html>'
      );
      printWin.document.close();
      // Printed from this page (not an inline script in the popup) so a strict Content-Security-Policy works.
      setTimeout(function () { try { printWin.focus(); printWin.print(); } catch (e) {} }, 350);
    } catch (e) {
      try { printWin.close(); } catch (x) {}
      triggerSamePagePrint();
    }
  });

  // Clear field error highlight live when user fills/updates a highlighted field
  EMP_LOCKABLE_IDS.concat(['taDailyRate']).forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var wrap = el.closest('.field');
      if (wrap && wrap.classList.contains('needs-fill')) validateEmployeeDetails(true);
    });
    el.addEventListener('change', function () {
      var wrap = el.closest('.field');
      if (wrap && wrap.classList.contains('needs-fill')) validateEmployeeDetails(true);
    });
  });

  TRAVEL_FIELD_IDS.concat(NONTRAVEL_FIELD_IDS).forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var wrap = el.closest('.field');
      if (wrap && wrap.classList.contains('needs-fill')) validateCurrentEntryForm(true);
    });
    el.addEventListener('change', function () {
      var wrap = el.closest('.field');
      if (wrap && wrap.classList.contains('needs-fill')) validateCurrentEntryForm(true);
    });
  });


  // ---- Cloudflare Worker + RapidAPI 5-Digit Train Route & Station Auto-Fill ----
  var WORKER_ROUTE_URL = 'https://ir-train-route-proxy.giveitback21.workers.dev';
  var NEGATIVE_CACHE_TTL_MS = 10 * 60000; // 10 min guard against repeated failed lookups while typing

  var activeRouteStops = [];
  var activeRouteTrainNo = '';
  var routeDropdownMode = false;
  var routeFetchTimer = null;
  var routeAbortController = null;
  var failedTrainTimestamps = {};

  function extractFiveDigitTrainNo(raw) {
    var s = String(raw || '').trim();
    if (!s || /^road$/i.test(s)) return '';
    var m = s.match(/\b(\d{5})\b/);
    return m ? m[1] : '';
  }

  function normalizeTimeForInput(rawTime) {
    var s = String(rawTime || '').trim();
    if (!s || s === '--' || s === '-' || /^source$/i.test(s) || /^dest/i.test(s)) return '';
    var m = s.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
    if (!m) return '';
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
    return ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2);
  }

  function isStoppageStation(st) {
    if (!st || typeof st !== 'object') return false;
    if (st.isHalt === false || st.halt === false || st.stoppage === false) return false;
    var haltStr = String(st.haltMinutes || st.halt_time || st.halt || '').trim().toLowerCase();
    if (haltStr === '0' || haltStr === '00' || haltStr === '0 min' || haltStr === 'pass' || haltStr === 'non-stop') {
      // Allow source/destination even if halt time is 0/empty
      var hasArr = !!normalizeTimeForInput(st.arrival || st.sta || st.arr || st.arrivalTime || st.arrival_time || '');
      var hasDep = !!normalizeTimeForInput(st.departure || st.std || st.dep || st.departureTime || st.departure_time || '');
      return hasArr || hasDep;
    }
    return true;
  }

  function normalizeTrainRoutePayload(payload, trainNo) {
    if (!payload || typeof payload !== 'object') return null;
    var root = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    var rawStops =
      (Array.isArray(root.route) && root.route) ||
      (Array.isArray(root.schedule) && root.schedule) ||
      (Array.isArray(root.stops) && root.stops) ||
      (root.train && Array.isArray(root.train.route) && root.train.route) ||
      [];

    var stops = rawStops
      .filter(isStoppageStation)
      .map(function (st, idx) {
        var stObj = st.station && typeof st.station === 'object' ? st.station : st;
        var code = String(
          st.stationCode || st.station_code || st.code || stObj.code || stObj.stationCode || ''
        ).trim().toUpperCase();
        var name = String(
          st.stationName || st.station_name || st.name || stObj.name || stObj.stationName || ''
        ).trim();
        var arrRaw = st.arrival || st.sta || st.arr || st.arrivalTime || st.arrival_time || '';
        var depRaw = st.departure || st.std || st.dep || st.departureTime || st.departure_time || '';
        if (!code && !name) return null;
        return {
          seq: typeof st.sequence === 'number' ? st.sequence : (idx + 1),
          stationCode: code || name.toUpperCase(),
          stationName: name || code,
          arrival: normalizeTimeForInput(arrRaw),
          departure: normalizeTimeForInput(depRaw)
        };
      })
      .filter(Boolean);

    var tObj = root.train && typeof root.train === 'object' ? root.train : root;
    var tName = String(
      tObj.trainName || tObj.train_name || tObj.name || root.trainName || root.train_name || ''
    ).trim();

    return {
      trainNo: String(trainNo),
      trainName: tName,
      stops: stops
    };
  }

  function setTrainNameDisplay(trainName) {
    var lbl = $('taJTrainNameLabel');
    if (!lbl) return;
    var clean = String(trainName || '').trim();
    if (!clean) {
      lbl.textContent = '';
      lbl.hidden = true;
      return;
    }
    lbl.textContent = clean;
    lbl.hidden = false;
  }

  // Shared 90-day browser cache (route-cache.js); the same entry is used by the Create Request tab.
  function readRouteLocalCache(trainNo) {
    if (!window.RouteCache) return null;
    var body = window.RouteCache.read(trainNo);
    if (!body) return null;
    var normalized = normalizeTrainRoutePayload(body, trainNo);
    return normalized && normalized.stops.length ? normalized : null;
  }

  function writeRouteLocalCache(trainNo, rawBody) {
    if (window.RouteCache) window.RouteCache.write(trainNo, rawBody);
  }

  function setRouteStatus(text, kind) {
    var bar = $('taJTrainRouteBar');
    var chip = $('taJTrainRouteChip');
    var manualBtn = $('taJManualStnBtn');
    if (!bar || !chip) return;
    if (!text) {
      bar.hidden = true;
      if (manualBtn) manualBtn.hidden = true;
      return;
    }
    bar.hidden = false;
    chip.textContent = text;
    chip.className = 'chip' + (kind ? (' ' + kind) : '');
    if (manualBtn) {
      manualBtn.hidden = !routeDropdownMode;
    }
  }

  function setStationDropdownMode(enabled) {
    routeDropdownMode = !!enabled;
    var fromInp = $('taJFrom');
    var toInp = $('taJTo');
    var fromSel = $('taJFromSelect');
    var toSel = $('taJToSelect');
    var manualBtn = $('taJManualStnBtn');

    if (fromSel && toSel && fromInp && toInp) {
      fromSel.hidden = !routeDropdownMode;
      toSel.hidden = !routeDropdownMode;
      fromInp.hidden = routeDropdownMode;
      toInp.hidden = routeDropdownMode;
    }
    if (manualBtn) {
      manualBtn.hidden = !routeDropdownMode;
      manualBtn.textContent = routeDropdownMode ? 'Type manually' : 'Use route list';
    }
  }

  function populateStationDropdowns(routeData) {
    var fromSel = $('taJFromSelect');
    var toSel = $('taJToSelect');
    var fromInp = $('taJFrom');
    var toInp = $('taJTo');
    if (!fromSel || !toSel || !fromInp || !toInp) return;

    activeRouteStops = (routeData && Array.isArray(routeData.stops)) ? routeData.stops : [];
    activeRouteTrainNo = (routeData && routeData.trainNo) || '';

    if (!activeRouteStops.length) {
      setStationDropdownMode(false);
      return;
    }

    var optsHtml = '<option value="">Select station</option>' + activeRouteStops.map(function (st, idx) {
      var label = st.stationCode + (st.stationName && st.stationName !== st.stationCode ? (' - ' + st.stationName) : '');
      return '<option value="' + esc(st.stationCode) + '" data-idx="' + idx + '">' + esc(label) + '</option>';
    }).join('');

    fromSel.innerHTML = optsHtml;
    toSel.innerHTML = optsHtml;

    var curFrom = fromInp.value.trim().toUpperCase();
    var curTo = toInp.value.trim().toUpperCase();
    if (curFrom) fromSel.value = curFrom;
    if (curTo) toSel.value = curTo;

    setStationDropdownMode(true);
  }

  function findStopByCode(code) {
    var upper = String(code || '').trim().toUpperCase();
    if (!upper || !activeRouteStops.length) return null;
    for (var i = 0; i < activeRouteStops.length; i++) {
      if (activeRouteStops[i].stationCode === upper) return activeRouteStops[i];
    }
    return null;
  }

  function syncTimingsFromSelectedStations() {
    var fromInp = $('taJFrom');
    var toInp = $('taJTo');
    var leftInp = $('taJLeft');
    var arrInp = $('taJArr');

    if (fromInp && leftInp) {
      var stFrom = findStopByCode(fromInp.value);
      if (stFrom && stFrom.departure) {
        leftInp.value = stFrom.departure;
        setFieldError('taJLeft', false);
      }
    }
    if (toInp && arrInp) {
      var stTo = findStopByCode(toInp.value);
      if (stTo && stTo.arrival) {
        arrInp.value = stTo.arrival;
        setFieldError('taJArr', false);
      }
    }
  }

  function applyNormalizedRouteToForm(routeData, sourceLabel) {
    if (!routeData || !Array.isArray(routeData.stops) || !routeData.stops.length) {
      setTrainNameDisplay('');
      setStationDropdownMode(false);
      setRouteStatus('No stoppage stations returned for train ' + (routeData && routeData.trainNo ? routeData.trainNo : ''), 'warn');
      return;
    }

    setTrainNameDisplay(routeData.trainName || '');
    populateStationDropdowns(routeData);
    syncTimingsFromSelectedStations();
    setRouteStatus(
      routeData.stops.length + ' halting stations' + (sourceLabel ? ' (' + sourceLabel + ')' : ''),
      'ok'
    );
  }

  async function triggerFiveDigitTrainLookup(rawVal) {
    var trainNo = extractFiveDigitTrainNo(rawVal);
    if (!trainNo) {
      if (activeRouteTrainNo) {
        activeRouteTrainNo = '';
        activeRouteStops = [];
      }
      setTrainNameDisplay('');
      setStationDropdownMode(false);
      setRouteStatus('', '');
      return;
    }

    if (activeRouteTrainNo === trainNo && activeRouteStops.length) {
      return;
    }

    // Layer 1: localStorage (0 ms, 0 API calls)
    var cached = readRouteLocalCache(trainNo);
    if (cached) {
      applyNormalizedRouteToForm(cached, 'cached');
      return;
    }

    // Cooldown guard so a failed 5-digit number isn't re-fetched repeatedly during edits
    if (failedTrainTimestamps[trainNo] && (Date.now() - failedTrainTimestamps[trainNo] < NEGATIVE_CACHE_TTL_MS)) {
      return;
    }

    if (!WORKER_ROUTE_URL || WORKER_ROUTE_URL.indexOf('YOUR_WORKER_URL') !== -1) {
      setStationDropdownMode(false);
      setRouteStatus('Configure WORKER_ROUTE_URL to load train stops.', 'warn');
      return;
    }

    // Layer 2: Cloudflare Worker proxy -> RapidAPI (cached on Cloudflare edge)
    if (routeAbortController) {
      try { routeAbortController.abort(); } catch (e) {}
    }
    routeAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;

    setRouteStatus('Loading stops for ' + trainNo + '…', '');

    try {
      var endpoint = WORKER_ROUTE_URL.replace(/\/+$/, '') + '?train=' + encodeURIComponent(trainNo);
      var fetchOpts = routeAbortController ? { signal: routeAbortController.signal } : {};
      var resp = await fetch(endpoint, fetchOpts);
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }
      var json = await resp.json();
      var normalized = normalizeTrainRoutePayload(json, trainNo);
      if (!normalized || !normalized.stops.length) {
        failedTrainTimestamps[trainNo] = Date.now();
        setTrainNameDisplay('');
        setStationDropdownMode(false);
        setRouteStatus('No route found for ' + trainNo + '. Enter stations manually.', 'warn');
        return;
      }
      delete failedTrainTimestamps[trainNo];
      writeRouteLocalCache(trainNo, json);
      applyNormalizedRouteToForm(normalized, 'live');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      failedTrainTimestamps[trainNo] = Date.now();
      setTrainNameDisplay('');
      setStationDropdownMode(false);
      setRouteStatus('Route lookup unavailable for ' + trainNo + '. Enter stations manually.', 'warn');
    }
  }

  function scheduleTrainLookup(rawVal) {
    if (routeFetchTimer) {
      clearTimeout(routeFetchTimer);
      routeFetchTimer = null;
    }
    var trainNo = extractFiveDigitTrainNo(rawVal);
    if (!trainNo) {
      triggerFiveDigitTrainLookup('');
      return;
    }
    // Instant 0ms fill when cached in localStorage
    if (readRouteLocalCache(trainNo)) {
      triggerFiveDigitTrainLookup(rawVal);
      return;
    }
    // Auto-trigger while typing a 5-digit number after a short debounce to avoid extra requests
    routeFetchTimer = setTimeout(function () {
      triggerFiveDigitTrainLookup(rawVal);
    }, 450);
  }

  // ---- Officer signature (photo -> transparent blue-ink PNG) ----
  var SIG_LEGACY_KEY = 'ta_signature_png_v1';   // older versions saved the signature here; it is deleted on load
  var SIG_INK = { r: 20, g: 61, b: 153 }; // #143d99, the blue pen used for all handwritten entries
  var SIG_MAX_SOURCE = 1400;
  var SIG_MAX_OUTPUT_W = 700;
  var SIG_MAX_BYTES = 2 * 1024 * 1024;            // largest photo accepted
  var SIG_MAX_DIM = 4000;                          // longest side accepted, in pixels
  var SIG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  function setSigStatus(text, kind, showRemove) {
    var row = $('taSigStatusRow');
    var chip = $('taSigChip');
    var rm = $('taSigRemove');
    if (!row || !chip) return;
    row.hidden = !text;
    chip.textContent = text || '';
    chip.className = 'chip' + (kind ? ' ' + kind : '');
    if (rm) rm.hidden = !showRemove;
  }

  function refreshSignatureUi() {
    var img = $('taSigPreview');
    var empty = $('taSigEmpty');
    if (img) {
      if (taSignatureUrl) img.src = taSignatureUrl;
      img.hidden = !taSignatureUrl;
    }
    if (empty) empty.hidden = !!taSignatureUrl;
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not open that image.')); };
      im.src = url;
    });
  }

  // Dark ink on light paper -> same ink as a transparent PNG in the bill's blue pen colour.
  function signatureFromImage(im) {
    var w = im.naturalWidth || im.width;
    var h = im.naturalHeight || im.height;
    if (!w || !h) throw new Error('Could not read that image.');
    var scale = Math.min(1, SIG_MAX_SOURCE / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);   // transparent PNG/WebP sources are treated as white paper
    ctx.drawImage(im, 0, 0, cw, ch);
    var data = ctx.getImageData(0, 0, cw, ch);
    var px = data.data;
    var n = cw * ch;

    var lum = new Uint8Array(n);
    var hist = new Uint32Array(256);
    for (var i = 0; i < n; i++) {
      var l = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
      lum[i] = l;
      hist[l]++;
    }
    function percentile(p) {
      var target = n * p, acc = 0;
      for (var v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
      return 255;
    }
    var paper = percentile(0.9);
    var ink = percentile(0.005);
    if (paper - ink < 45) {
      throw new Error('Signature not clear enough. Use dark ink on plain white paper with even light.');
    }

    var minX = cw, minY = ch, maxX = -1, maxY = -1;
    var alpha = new Uint8Array(n);
    for (var y = 0; y < ch; y++) {
      for (var x = 0; x < cw; x++) {
        var idx = y * cw + x;
        var t = (paper - lum[idx]) / (paper - ink);       // 0 = paper, 1 = darkest ink
        var a = (t - 0.2) / (0.6 - 0.2);                  // soft threshold removes paper noise/shadows
        a = a < 0 ? 0 : (a > 1 ? 1 : a);
        var a8 = Math.round(a * 255);
        alpha[idx] = a8;
        if (a8 > 90) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) throw new Error('No signature found in that photo.');

    var pad = 6;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(cw - 1, maxX + pad); maxY = Math.min(ch - 1, maxY + pad);
    var sw = maxX - minX + 1;
    var sh = maxY - minY + 1;

    var crop = document.createElement('canvas');
    crop.width = sw; crop.height = sh;
    var cctx = crop.getContext('2d');
    var out = cctx.createImageData(sw, sh);
    for (var yy = 0; yy < sh; yy++) {
      for (var xx = 0; xx < sw; xx++) {
        var o = (yy * sw + xx) * 4;
        out.data[o] = SIG_INK.r;
        out.data[o + 1] = SIG_INK.g;
        out.data[o + 2] = SIG_INK.b;
        out.data[o + 3] = alpha[(minY + yy) * cw + (minX + xx)];
      }
    }
    cctx.putImageData(out, 0, 0);

    var finalCanvas = crop;
    if (sw > SIG_MAX_OUTPUT_W) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = SIG_MAX_OUTPUT_W;
      finalCanvas.height = Math.max(1, Math.round(sh * SIG_MAX_OUTPUT_W / sw));
      var fctx = finalCanvas.getContext('2d');
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(crop, 0, 0, finalCanvas.width, finalCanvas.height);
    }
    return finalCanvas.toDataURL('image/png');
  }

  // The signature lives in memory only: it is never written to localStorage, so it is gone on reload.
  function purgeLegacySignature() {
    try { window.localStorage.removeItem(SIG_LEGACY_KEY); } catch (e) {}
  }

  function sigMb(n) { return (n / (1024 * 1024)).toFixed(1) + ' MB'; }

  if ($('taSigInput')) {
    $('taSigInput').addEventListener('change', function () {
      var input = this;
      var file = input.files && input.files[0];
      if (!file) return;
      if (SIG_TYPES.indexOf(file.type) < 0) {
        setSigStatus('Please choose a JPG, PNG or WebP image.', 'bad', !!taSignatureUrl);
        input.value = '';
        return;
      }
      if (file.size > SIG_MAX_BYTES) {
        setSigStatus('This image is ' + sigMb(file.size) + '. The maximum allowed size is ' + sigMb(SIG_MAX_BYTES) +
          '. Choose a smaller photo or crop it first.', 'bad', !!taSignatureUrl);
        input.value = '';
        return;
      }
      setSigStatus('Processing signature…', '', false);
      loadImageFromFile(file).then(function (im) {
        var w = im.naturalWidth || im.width;
        var h = im.naturalHeight || im.height;
        if (w > SIG_MAX_DIM || h > SIG_MAX_DIM) {
          throw new Error('This image is ' + w + ' × ' + h + ' px. The maximum allowed is ' + SIG_MAX_DIM + ' × ' + SIG_MAX_DIM +
            ' px. Resize or crop it and try again.');
        }
        taSignatureUrl = signatureFromImage(im);
        refreshSignatureUi();
        renderAll();
        setSigStatus('Signature added to the bill', 'ok', true);
      }).catch(function (err) {
        setSigStatus(err && err.message ? err.message : 'Could not process that image.', 'bad', !!taSignatureUrl);
      }).then(function () { input.value = ''; });
    });
  }
  if ($('taSigRemove')) {
    $('taSigRemove').addEventListener('click', function () {
      taSignatureUrl = '';
      refreshSignatureUi();
      renderAll();
      setSigStatus('', '', false);
    });
  }

  // ---- Initialize ----
  purgeLegacySignature();
  var employeeLoading = loadEmployeeDetails();   // defaults now, saved (encrypted) details a moment later
  refreshSignatureUi();
  applyDateLimits();
  resetEntryForm('travel');
  renderAll();
  employeeLoading.then(function () {
    applyDateLimits();
    resetEntryForm('travel');
    renderAll();
  });
})();
