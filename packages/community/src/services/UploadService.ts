import { API } from './index';

export type UploadResourceType = 'profile' | 'photo' | 'equipment' | 'editor';

const UploadService = {
  uploadImage: function (
    file: File,
    resourceType: UploadResourceType,
    withThumbnail?: boolean,
  ) {
    const data = new FormData();
    data.append('image', file);

    return API.post<{
      imgUrl: string;
      thumbnailUrl?: string;
    }>('upload/image', data, {
      params: { type: resourceType, thumbnail: withThumbnail },
    });
  },

  /**
   * A profile photo, 300px on its short side; answers its URL. Needs no
   * token, so the signups use it before the account exists.
   */
  uploadProfilePhoto: function (photo: File) {
    const data = new FormData();
    data.append('image', photo);
    return API.post<{ url: string }>('upload/profile-photo', data);
  },
};

export default UploadService;
