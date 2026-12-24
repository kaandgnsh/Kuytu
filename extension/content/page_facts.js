/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
/* Runs once when the security panel asks for the page of a tab. It reads and changes nothing.
 * Values that a visitor typed or that sign them in are never read, only their names. */
(() => {
  'use strict';
  const short = (value, length = 300) => String(value ?? '').trim().slice(0, length);
  const attempt = (read) => {
    try { return read(); } catch { return undefined; }
  };
  // The page could answer with anything, so only short texts pass.
  const page = window.wrappedJSObject || window;
  const version = (read) => {
    const value = attempt(read);
    return typeof value === 'string' && /^v?\d+(\.\d+)*/.test(value) ? value.replace(/^v/, '').slice(0, 20) : '';
  };
  const libraries = [
    ['jQuery', () => page.jQuery.fn.jquery], ['jQuery UI', () => page.jQuery.ui.version],
    ['Bootstrap', () => page.bootstrap.Tooltip.VERSION || page.jQuery.fn.tooltip.Constructor.VERSION],
    ['AngularJS', () => page.angular.version.full], ['Angular', () => document.querySelector('[ng-version]').getAttribute('ng-version')],
    ['React', () => page.React.version], ['Vue', () => page.Vue.version || document.querySelector('[data-v-app]').__vue_app__.version],
    ['Lodash', () => page._.runInContext && page._.VERSION], ['Underscore', () => !page._.runInContext && page._.VERSION], ['Moment.js', () => page.moment.version], ['Handlebars', () => page.Handlebars.VERSION],
    ['DOMPurify', () => page.DOMPurify.version], ['Next.js', () => page.next.version], ['Three.js', () => page.THREE.REVISION],
    ['D3', () => page.d3.version], ['Ember', () => page.Ember.VERSION], ['Backbone', () => page.Backbone.VERSION],
    ['jQuery Mobile', () => page.jQuery.mobile.version], ['DataTables', () => page.jQuery.fn.dataTable.version], ['Knockout', () => page.ko.version],
    ['Mustache', () => page.Mustache.version], ['Axios', () => page.axios.VERSION], ['CKEditor', () => page.CKEDITOR.version], ['CKEditor 5', () => page.CKEDITOR_VERSION],
    ['TinyMCE', () => `${page.tinymce.majorVersion}.${page.tinymce.minorVersion}`], ['Quill', () => page.Quill.version], ['Froala', () => page.FroalaEditor.VERSION],
    ['PDF.js', () => page.pdfjsLib.version], ['Chart.js', () => page.Chart.version], ['Highcharts', () => page.Highcharts.version], ['ECharts', () => page.echarts.version],
    ['highlight.js', () => page.hljs.versionString], ['Video.js', () => page.videojs.VERSION], ['GSAP', () => page.gsap.version], ['Alpine.js', () => page.Alpine.version],
    ['MathJax', () => page.MathJax.version], ['Prototype', () => page.Prototype.Version], ['MooTools', () => page.MooTools.version],
    ['Dojo', () => `${page.dojo.version.major}.${page.dojo.version.minor}.${page.dojo.version.patch}`], ['Ext JS', () => page.Ext.versions?.extjs?.version || page.Ext.version],
    ['JSZip', () => page.JSZip.version], ['UAParser.js', () => page.UAParser.VERSION],
  ].map(([name, read]) => [name, version(read)]).filter(([, found]) => found);

  const comments = [];
  const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
  while (comments.length < 40 && walker.nextNode()) {
    const text = short(walker.currentNode.data);
    // React, Vue, Angular and old Internet Explorer leave marks that say nothing.
    if (text.length > 3 && !/^(\[if |<!\[endif|\/?\$|react-|ng-|bindings=|\[|\]|\/)/.test(text)) comments.push(text);
  }

  const forms = [...document.forms].slice(0, 30).map((form) => ({
    // form.action can be an input field with that name.
    action: attempt(() => new URL(form.getAttribute('action') || '', document.baseURI).href) || '',
    method: (form.getAttribute('method') || 'get').toUpperCase(),
    password: Boolean(form.querySelector('input[type="password" i]')),
    hidden: [...form.querySelectorAll('input[type="hidden" i]')].slice(0, 20).map((input) => short(input.name, 60)).filter(Boolean),
  }));

  const scripts = [...document.querySelectorAll('script[src]')]
    .filter((node) => /^https?:/.test(node.src) && new URL(node.src).origin !== location.origin && !node.integrity)
    .slice(0, 50).map((node) => short(node.src));

  const sources = [...document.querySelectorAll('script[src]')].map((node) => node.src).filter((src) => /^https?:/.test(src))
    .slice(0, 100).map((src) => short(src.split(/[?#]/)[0]));

  const names = (storage) => attempt(() => Object.keys(storage()).slice(0, 200).map((key) => short(key, 80))) || [];
  return {
    url: location.href, title: short(document.title, 200), generator: short(document.querySelector('meta[name="generator" i]')?.content, 100),
    marks: [
      ['WordPress', 'link[href*="/wp-content/"], script[src*="/wp-includes/"]'], ['Shopify', 'script[src*="cdn.shopify.com"]'],
      ['Drupal', '[data-drupal-selector], script[src*="/core/misc/drupal"]'], ['Joomla', 'script[src*="/media/system/js/"], script[src*="/media/vendor/joomla"]'],
      ['Next.js', '#__next, script[src*="/_next/"]'], ['Nuxt', '#__nuxt'], ['SvelteKit', 'script[src*="/_app/immutable/"], link[href*="/_app/immutable/"]'],
      ['Laravel Livewire', '[wire\\:id]'], ['ASP.NET', 'input[name="__VIEWSTATE"]'], ['Google Tag Manager', 'script[src*="googletagmanager.com"]'],
      ['Cloudflare Turnstile', 'script[src*="challenges.cloudflare.com"]'], ['reCAPTCHA', 'script[src*="/recaptcha/"]'],
    ].filter(([, selector]) => document.querySelector(selector)).map(([name]) => name),
    libraries, comments, forms, scripts, sources, storage: [...names(() => localStorage), ...names(() => sessionStorage)],
  };
})();
