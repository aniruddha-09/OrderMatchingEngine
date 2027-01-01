import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/login" },
});

export const config = {
  matcher: [
    "/terminal/:path*",
    "/markets/:path*",
    "/portfolio/:path*",
    "/journal/:path*",
    "/stats/:path*",
    "/events/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
  ],
};
