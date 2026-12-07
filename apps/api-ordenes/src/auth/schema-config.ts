import { betterAuth } from 'better-auth';
import { admin, twoFactor } from 'better-auth/plugins';

// Schema-generation only. Never mount this instance as a public server.
export const auth = betterAuth({
  emailAndPassword: { enabled: true, disableSignUp: true },
  plugins: [admin(), twoFactor()],
});
