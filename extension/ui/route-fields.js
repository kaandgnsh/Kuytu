'use strict';

/* The fields for a connection, used for a container and for a workspace. */
function labelled(tag, label, properties) {
  const node = Object.assign(document.createElement(tag), properties);
  node.setAttribute('aria-label', label);
  return node;
}

function routeFields(name, say) {
  const kind = labelled('select', `${say('Bağlantı', 'Connection')}: ${name}`, {});
  for (const [value, text] of [
    ['direct', say('Doğrudan', 'Direct')], ['tor', 'Tor'], ['socks', 'SOCKS5 proxy'], ['http', 'HTTP proxy'], ['https', 'HTTPS proxy'],
  ]) kind.append(new Option(text, value));
  const host = labelled('input', say('Proxy adresi', 'Proxy address'), { type: 'text', placeholder: '127.0.0.1' });
  const port = labelled('input', say('Bağlantı noktası', 'Port'), { type: 'number', min: 1, max: 65535, placeholder: '1080' });
  const update = () => { host.hidden = port.hidden = ['direct', 'tor'].includes(kind.value); };
  kind.addEventListener('change', update);
  return {
    nodes: [kind, host, port],
    write({ kind: chosen, proxy }) {
      kind.value = proxy ? proxy.type : chosen;
      host.value = proxy ? proxy.host : '';
      port.value = proxy ? proxy.port : '';
      update();
    },
    read: () => (host.hidden ? { kind: kind.value }
      : { kind: 'proxy', proxy: { type: kind.value, host: host.value.trim(), port: Number(port.value) } }),
  };
}
