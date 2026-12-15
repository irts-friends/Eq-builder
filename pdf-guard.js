/* pdf-guard.js - one place that opens uploaded PDFs, with hard limits and clear errors. */
(function () {
  'use strict';
  var MAX_BYTES = 1024 * 1024;   // 1 MB
  var MAX_PAGES = 5;

  function mb(n) { return (n / (1024 * 1024)).toFixed(1) + ' MB'; }

  // The reader loads asynchronously; wait for it (briefly) instead of failing if the user is quick.
  function readerReady(ms) {
    return new Promise(function (resolve) {
      if (window.pdfjsLib) return resolve(true);
      if (window.pdfjsLoadError) return resolve(false);
      var timer = setTimeout(function () { finish(!!window.pdfjsLib); }, ms);
      function finish(ok) {
        clearTimeout(timer);
        window.removeEventListener('pdfjs-ready', onReady);
        window.removeEventListener('pdfjs-failed', onFail);
        resolve(ok);
      }
      function onReady() { finish(true); }
      function onFail() { finish(false); }
      window.addEventListener('pdfjs-ready', onReady);
      window.addEventListener('pdfjs-failed', onFail);
    });
  }

  // label: what the user is uploading, e.g. 'ticket PDF' or 'TA bill PDF' (used in messages).
  async function open(file, label) {
    label = label || 'PDF';
    if (!(await readerReady(10000))) {
      throw new Error('The PDF reader could not load. Reload the page and try again. If it keeps happening, check that the vendor/pdfjs files were uploaded with the site.');
    }
    if (file.size > MAX_BYTES) {
      throw new Error('This ' + label + ' is ' + mb(file.size) + '. The maximum allowed size is 1 MB. Please upload a smaller file.');
    }
    var buf = await file.arrayBuffer();
    var head = new Uint8Array(buf.slice(0, 5));
    if (head.length < 5 || head[0] !== 0x25 || head[1] !== 0x50 || head[2] !== 0x44 || head[3] !== 0x46 || head[4] !== 0x2D) {
      throw new Error('Invalid PDF file. Please upload a valid ' + label + '.');
    }
    var pdf;
    try {
      pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buf),
        isEvalSupported: false,   // never compile PDF-supplied code
        enableXfa: false
      }).promise;
    } catch (e) {
      throw new Error('Invalid or corrupted PDF file. Please upload a valid ' + label + '.');
    }
    if (pdf.numPages > MAX_PAGES) {
      var n = pdf.numPages;
      try { pdf.destroy(); } catch (e) {}
      throw new Error('This ' + label + ' has ' + n + ' pages. A maximum of ' + MAX_PAGES + ' pages is allowed.');
    }
    return pdf;
  }

  window.PdfGuard = { open: open, MAX_BYTES: MAX_BYTES, MAX_PAGES: MAX_PAGES };
})();
