import { BadRequestError } from '../errors';
import { resizeImageBuffer } from '../utils/resize';
import {
  s3ImageUrlPrefix,
  uploadImageToS3,
  type S3ResourceType,
} from '../utils/upload';

/** The thumbnail's short side, in pixels. */
const THUMBNAIL_SHORT_SIDE = 360;
/** A profile photo's short side, in pixels. */
const PROFILE_SHORT_SIDE = 300;

/**
 * Resizes the image (and, when asked, a thumbnail of it) and uploads it to
 * S3 under the resource type. Throws 400 when the file is not an image the
 * resizer can read, before anything is uploaded.
 */
export async function uploadImage(
  image: Buffer,
  resourceType: S3ResourceType,
  withThumbnail: boolean,
) {
  let resized: Buffer[];
  try {
    resized = await Promise.all([
      resizeImageBuffer(image),
      ...(withThumbnail
        ? [
            resizeImageBuffer(image, {
              shortSideSize: THUMBNAIL_SHORT_SIDE,
            }),
          ]
        : []),
    ]);
  } catch {
    throw new BadRequestError('Image is not valid');
  }
  const [imgUrl, thumbnailUrl] = await Promise.all(
    resized.map((buffer) => uploadImageToS3(buffer, resourceType)),
  );
  return { imgUrl, thumbnailUrl };
}

/**
 * Resizes a profile photo and uploads it to S3; answers its URL
 * (`POST /upload/profile-photo`, which needs no token, so a member can pick a
 * photo while signing up and send the URL with the signup). Throws 400 when
 * the file is not an image.
 */
export async function uploadProfilePhoto(photo: Buffer) {
  let resized: Buffer;
  try {
    resized = await resizeImageBuffer(photo, {
      shortSideSize: PROFILE_SHORT_SIDE,
    });
  } catch {
    throw new BadRequestError('Image is not valid');
  }
  return uploadImageToS3(resized, 'profile');
}

/**
 * The profile photo URL a request sent, or undefined without one. Throws 400
 * unless it is a photo `uploadProfilePhoto` put in S3, so a member can't
 * point their profile at any address.
 */
export function uploadedProfilePhotoUrl(url: string | undefined) {
  if (!url) return undefined;
  const prefix = s3ImageUrlPrefix('profile');
  const key = url.startsWith(prefix) ? url.slice(prefix.length) : '';
  if (!/^[0-9]{8}\/[0-9a-f-]{36}$/.test(key)) {
    throw new BadRequestError('profileUrl is not valid');
  }
  return url;
}
