import { User } from "@/models";
import { setUserPassword } from "@/lib/auth-credentials";

/**
 * Passwords are not stored on the user document, so demo data creates the
 * profile first and then the sign-in credential.
 */
export async function createDemoUser(data: Record<string, any>) {
  const { password, ...profile } = data;
  const user = await new User(profile).save();
  await setUserPassword(user._id, password, { revokeSessions: false });
  return user;
}
