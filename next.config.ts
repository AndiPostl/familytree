import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    // vinext wendet dieses Limit auf jeden multipart/form-data-POST an – also auch auf
    // Urkunden-Uploads und die Wiederherstellung einer Sicherung. 100 MB entspricht dem
    // Limit von Cloudflare Workers.
    serverActions: { bodySizeLimit: '100mb' },
  },
};

export default nextConfig;
