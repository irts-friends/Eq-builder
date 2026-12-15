// Loads the self-hosted PDF.js (vendor/pdfjs) and exposes it as window.pdfjsLib.
// The vendored files are ES modules saved with a .js extension, so every static host serves them with a
// JavaScript content type (some hosts do not for .mjs).
// To update PDF.js: replace the two files in vendor/pdfjs with the "legacy/build" pdf.min.mjs and
// pdf.worker.min.mjs from the newest pdfjs-dist release, keeping the names pdf.min.js / pdf.worker.min.js.
(function () {
  'use strict';
  var base = new URL('vendor/pdfjs/', document.baseURI);
  import(new URL('pdf.min.js', base).href).then(function (lib) {
    lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', base).href;
    window.pdfjsLib = lib;
    window.dispatchEvent(new Event('pdfjs-ready'));
  }).catch(function (e) {
    window.pdfjsLoadError = String((e && e.message) || e);
    if (window.console) console.error('PDF.js failed to load from vendor/pdfjs:', e);
    window.dispatchEvent(new Event('pdfjs-failed'));
  });
})();
