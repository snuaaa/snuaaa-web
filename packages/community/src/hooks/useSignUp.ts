import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import useAuth from '~/hooks/useAuth';
import {
  sessionQueryOptions,
  type Session,
} from '~/hooks/queries/useAuthQueries';
import AuthService from '~/services/AuthService';
import UploadService from '~/services/UploadService';
import UserService from '~/services/UserService';

/**
 * Sends a signup, then signs the new member in so 시작하기 goes straight to
 * the site. If signing in fails, the done screen sends them to log in.
 * A profile photo goes up only once they are signed in, through the same
 * upload as the profile edit (`upload/image`, then `PATCH user`), so the API
 * has no upload open to anyone. If it fails, the account is still made and
 * `photoFailed` tells the done screen to say so.
 */
export default function useSignUp() {
  const { authLogin } = useAuth();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  /** Uploads the photo as the signed-in member's and shows it in the session. */
  const savePhoto = async (photo: File) => {
    const { data } = await UploadService.uploadImage(photo, 'profile');
    const url = data.imgUrl;
    await UserService.updateMyProfilePhoto(url);
    queryClient.setQueryData<Session | null>(
      sessionQueryOptions().queryKey,
      (session) =>
        session && {
          ...session,
          user: { ...session.user, profile_url: url, profile_path: url },
        },
    );
  };

  /**
   * Runs `request`; on failure shows `toMessage(err)` and answers null.
   * Otherwise signs in with `id` and `password`, adds `photo` if any, and
   * answers the result.
   */
  const signUp = async <T>(
    request: () => Promise<T>,
    account: { id: string; password: string },
    photo: File | undefined,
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
    let signedIn = false;
    try {
      const { data } = await AuthService.logIn({
        ...account,
        autoLogin: false,
      });
      authLogin(data.token, data.autoLogin, data.userInfo);
      signedIn = true;
    } catch (err) {
      console.error(err);
    }
    if (photo) {
      try {
        if (!signedIn) throw new Error('Not signed in');
        await savePhoto(photo);
      } catch (err) {
        console.error(err);
        setPhotoFailed(true);
      }
    }
    setLoggedIn(signedIn);
    setSubmitting(false);
    return result;
  };

  return { signUp, submitting, error, setError, loggedIn, photoFailed };
}
