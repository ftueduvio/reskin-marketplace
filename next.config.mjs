/**
 * ReSkin — Next.js config
 * - remotePatterns: Supabase Storage (cloud + local CLI) và các domain ảnh mẫu dùng cho seed/demo.
 * - Host Supabase được suy ra từ NEXT_PUBLIC_SUPABASE_URL để không phải sửa tay khi đổi project.
 */

/** @returns {import('next').NextConfig['images']['remotePatterns']} */
function supabaseStoragePatterns() {
  /** @type {NonNullable<import('next').NextConfig['images']>['remotePatterns']} */
  const patterns = [];
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return patterns;
  try {
    const url = new URL(raw);
    const protocol = /** @type {'http' | 'https'} */ (url.protocol.replace(':', ''));
    for (const pathname of [
      '/storage/v1/object/public/**', // bucket public: product-media
      '/storage/v1/object/sign/**', // signed URL: verification-docs (private)
      '/storage/v1/render/image/**', // image transformation
    ]) {
      patterns.push({ protocol, hostname: url.hostname, port: url.port, pathname });
    }
  } catch {
    // URL không hợp lệ -> bỏ qua, các pattern tĩnh bên dưới vẫn hoạt động.
  }
  return patterns;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      ...supabaseStoragePatterns(),
      // Mọi project Supabase cloud
      { protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/**' },
      // Supabase CLI local (supabase start)
      { protocol: 'http', hostname: '127.0.0.1', port: '54321', pathname: '/storage/v1/**' },
      { protocol: 'http', hostname: 'localhost', port: '54321', pathname: '/storage/v1/**' },
      // Domain ảnh mẫu cho seed / demo
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'plus.unsplash.com' },
      { protocol: 'https', hostname: 'images.pexels.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'i.pravatar.cc' },
      { protocol: 'https', hostname: 'api.dicebear.com' },
      // Kho ảnh mỹ phẩm thật từ Open Beauty Facts
      { protocol: 'https', hostname: 'images.openbeautyfacts.org' },
      // Avatar từ OAuth (Google)
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  experimental: {
    // Ảnh đã nén WebP <300KB phía client, cho phép body Server Action tối đa 4MB cho batch upload/OCR.
    serverActions: { bodySizeLimit: '4mb' },
  },
};

export default nextConfig;
