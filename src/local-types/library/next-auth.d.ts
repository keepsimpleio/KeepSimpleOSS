import 'next-auth';

declare module 'next-auth' {
  interface Session {
    expires: string;
  }

  interface JWT {
    provider?: string;
    accessToken?: string;
  }
}
