import { useRef, useState } from 'react';

import useAuth from '~/hooks/useAuth';
import AuthService from '~/services/AuthService';
import UploadService from '~/services/UploadService';

const PHOTO_FAILED =
  '프로필 사진을 올리지 못했어요. 다른 사진을 고르거나 사진 없이 가입해 주세요.';

/**
 * Sends a signup, then signs the new member in so 시작하기 goes straight to
 * the site. If signing in fails, the done screen sends them to log in.
 * A profile photo goes up first (`UploadService.uploadProfilePhoto`), and the signup sends
 * its URL; a retry with the same photo reuses the URL.
 */
export default function useSignUp() {
  const { authLogin } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const uploaded = useRef<{ photo: File; url: string } | null>(null);

  const uploadPhoto = async (photo: File) => {
    if (uploaded.current?.photo !== photo) {
      const { data } = await UploadService.uploadProfilePhoto(photo);
      uploaded.current = { photo, url: data.url };
    }
    return uploaded.current.url;
  };

  /**
   * Uploads `photo` if any, then runs `request` with its URL; on failure
   * shows `toMessage(err)` and answers null. Otherwise signs in with `id`
   * and `password` and answers the result.
   */
  const signUp = async <T>(
    request: (profileUrl: string | undefined) => Promise<T>,
    account: { id: string; password: string },
    photo: File | undefined,
    toMessage: (err: unknown) => string | Promise<string>,
  ): Promise<T | null> => {
    setSubmitting(true);
    setError(null);
    let profileUrl: string | undefined;
    if (photo) {
      try {
        profileUrl = await uploadPhoto(photo);
      } catch (err) {
        console.error(err);
        setError(PHOTO_FAILED);
        setSubmitting(false);
        return null;
      }
    }
    let result: T;
    try {
      result = await request(profileUrl);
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
