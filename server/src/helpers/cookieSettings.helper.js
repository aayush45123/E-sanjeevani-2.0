export const getCookieSettings = () => {
  const isProduction =
    process.env.NODE_ENV === "production" || process.env.RENDER === "true";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: process.env.COOKIE_SAMESITE || (isProduction ? "none" : "lax"),
    path: "/",
  };
};
