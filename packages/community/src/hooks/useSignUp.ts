import { useState } from 'react';

import useAuth from '~/hooks/useAuth';
import AuthService from '~/services/AuthService';

/**
 * Sends a signup, then signs the new member in so 홈으로 이동 goes straight to
 * the site. If signing in fails, the done screen sends them to log in.
 * The signup asks only what the account needs; the profile photo and the
 * introduction come later, from 프로필 (the done screen points there).
 */
export default function useSignUp() {
  const { authLogin } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  /**
   * Runs `request`; on failure shows `toMessage(err)` and answers null.
   * Otherwise signs in with `id` and `password` and answers the result.
   */
  const signUp = async <T>(
    request: () => Promise<T>,
    account: { id: string; password: string },
    toMessage: (err: unknown) => string | Promise<string>,
  ): Promise<T | null> => {
    setSubmitting(true);
    setError(null);
    let result: T;
    try {
      result = await request();
    } catch (err) {
      console.error(err);
      setError(await toMessage(err));
      setSubmitting(false);
      return null;
    }
    try {
      const { data } = await AuthService.logIn({
        ...account,
        autoLogin: false,
      });
      authLogin(data.token, data.autoLogin, data.userInfo);
      setLoggedIn(true);
    } catch (err) {
      console.error(err);
    }
    setSubmitting(false);
    return result;
  };

  return { signUp, submitting, error, setError, loggedIn };
}
