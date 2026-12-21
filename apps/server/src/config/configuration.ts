export default () => ({
  app: {
    name: 'CodeForge API',
    port: Number(process.env.PORT ?? 3000),
    env: process.env.NODE_ENV ?? 'development',
    webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    adminOrigin: process.env.ADMIN_ORIGIN ?? 'http://localhost:5174',
  },
});
