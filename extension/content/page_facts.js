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
    ['Lodash', () => page._.VERSION], ['Moment.js', () => page.moment.version], ['Handlebars', () => page.Handlebars.VERSION],
    ['DOMPurify', () => page.DOMPurify.version], ['Next.js', () => page.next.version], ['Three.js', () => page.THREE.REVISION],
    ['D3', () => page.d3.version], ['Ember', () => page.Ember.VERSION], ['Backbone', () => page.Backbone.VERSION],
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
    libraries, comments, forms, scripts, storage: [...names(() => localStorage), ...names(() => sessionStorage)],
  };
})();
