// Security headers for the approved static site and the push configuration endpoint.
const headers = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'sha256-QScP5tr7PLuiOn8MCrETs8GBUBFBaMIUpaSEMSkQhTI=' 'sha256-pUWV6Jv04w+sFfgr0NYkUgsJm9pyLQA2YZy+3uVz3M4=' 'sha256-dxTWjqIqnfnG0xVzk7qBqZ5V2cx+QAXsAG5LMTTAE/s=' 'sha256-0/SOZFYt0HGI4NGmglwjH8darc8unywgyJcC2OP5dno=' 'sha256-4IOI3g71Ka1YBFrakiSllriYi9ap5I6CTJZGtS98utE=' 'sha256-dfZW55ggMv/XJBjFyVLl/4cuUHKYznAf93BjTXDZkoY=' 'sha256-g8xMafTv+3+mEgHQl8MAeQuV2wuGJMSkrn+/wZiwmvg=' 'sha256-0krDHjMpL7CK+vU0B470rwN1ufFyw+AniA71IAolRIA=' 'sha256-yL1OWr50LK/hdCbNCR1p+IMQ73rS/1STohsQjRB8D/A=' 'sha256-F6LGgp2Wt9pvmJ3YZcj8rXDtmk+xjwhkc8M2c1TmxX4=' 'sha256-/QoiWwyW3lMOArtHI5BDJSSZRI86hiJbGUSxAvbp6i0=' 'sha256-xXUkU935rkxx+2wduaNMsl0xVkd6zPHKPU/MVDND/Vc=' 'sha256-2gXg9Ox5ERZJFDtpRgfbR4j2FH6zqz2mnyLt7mxeE3Q=' 'sha256-strJq7H6QR/JuCtzvQ/r7apDsBM3xdanDOy0PFGgcD8=' 'sha256-G2yC62VxeIfVdEWCgcevoEGUy9EhQy1KaW+KPpXMfnc=' 'sha256-6M6tRw2cqY8eSsjkVyL4S7KXluHz3lG9l4pD7HfB134=' 'sha256-KtLJakvxHbENvoBL3gC/V+03nA3bq7OYSopOqDJ4ea4=' 'sha256-zfh+Z8nnUrnIAObl2oILXtemoQwPskR8AjiGX3KsnpU=' 'sha256-hv1AUyXC5TC3yVW9Ff1WXePpglSD5wkg78YJwm+CutU=' 'sha256-WYmAYYUwJTSfnnguo+AVJOnSb+qqZVmhKypW0Y2qEN4=' 'sha256-wf7erjf2vlmYddoXqoajKCSabxEHvO8a6lllixgnclU=' 'sha256-6jMI5o5J9cPCA3VoMrFXz85TM5ERInq+wHHclw831nQ=' 'sha256-u0OWW1luxi1JedxUMRX0HHijujYI1OE9uRWCIryE37w=' 'sha256-xKVxpkqVbw5QjwuSJa2IAjp82vxHFLSZPICZdhmYhH8=' 'sha256-6LOo/hCS6LQN5YQJro4Zfy8brEktbCl//UawUmjabwM=' 'sha256-TPu2h8hhAwLDZvqClCGix2op0Y8qGs86k7nk9mDY1f0=' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https://images.unsplash.com data:; connect-src 'self' https://vmrhohvvdapvebxxiilu.supabase.co wss://vmrhohvvdapvebxxiilu.supabase.co; upgrade-insecure-requests"
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/push') {
      let body;
      if (request.method === 'POST') { try { body = await request.json(); } catch {} }
      if (body?.action === 'config') return Response.json({enabled:false,publicKey:null},{headers:{'Cache-Control':'no-store'}});
      return Response.json({error:'Push is not configured'},{status:503,headers:{'Cache-Control':'no-store'}});
    }
    if (url.pathname === '/_headers' || url.pathname === '/aq-worker.js') return new Response('Not found',{status:404});
    const response = await env.ASSETS.fetch(request);
    const result = new Response(response.body,response);
    for (const [name,value] of Object.entries(headers)) result.headers.set(name,value);
    return result;
  }
};
