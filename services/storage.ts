import * as FileSystem from 'expo-file-system/legacy';

const CLOUD_NAME = 'dy9z6u9pi';
const UPLOAD_PRESET = 'jimpitan_upload';

export async function uploadImage(uri: string): Promise<string> {
  try {
    let finalUri = uri;

    console.log('📸 ORIGINAL URI:', uri);

    // Android content:// fix
    if (uri.startsWith('content://')) {
      const fileName = `upload_${Date.now()}.jpg`;

      const tempPath =
        FileSystem.cacheDirectory + fileName;

      await FileSystem.copyAsync({
        from: uri,
        to: tempPath,
      });

      finalUri = tempPath;
    }

    console.log('📂 FINAL URI:', finalUri);

    // Base64
    const base64 =
      await FileSystem.readAsStringAsync(
        finalUri,
        {
          encoding:
            FileSystem.EncodingType.Base64,
        }
      );

    const formData = new FormData();

    formData.append(
      'file',
      `data:image/jpeg;base64,${base64}`
    );

    formData.append(
      'upload_preset',
      UPLOAD_PRESET
    );

    console.log('☁️ Uploading to Cloudinary...');

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      {
        method: 'POST',
        body: formData,
      }
    );

    const data = await response.json();

    console.log('☁️ CLOUDINARY RESPONSE:', data);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        'Upload gagal'
      );
    }

    return data.secure_url;

  } catch (error: any) {
    console.log('❌ STORAGE ERROR:', error);
    throw error;
  }
}