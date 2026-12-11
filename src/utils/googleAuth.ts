// Web OAuth client from the Firebase project "chikki-ai-assistanat".
// Used when exchanging Google Sign-In through the backend.
export const GOOGLE_WEB_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim() ||
  '1058294457455-d80mafoe53daumn0fku83eb2vr56dadn.apps.googleusercontent.com';
