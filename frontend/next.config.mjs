/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a fully static bundle into `out/` so the FastAPI backend can serve
  // the UI and the API from a single port.
  output: "export",
  // Export each route as `<route>/index.html` so deep links / refreshes work
  // when served by a static file server.
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
