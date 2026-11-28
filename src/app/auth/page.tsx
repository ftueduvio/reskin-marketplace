import type { Metadata } from 'next';
import { AuthExperience } from '@/components/auth/AuthExperience';
import { isSupabaseConfigured } from '@/lib/demo-session';

export const metadata: Metadata = {
  title: 'Đăng ký & Đăng nhập',
};

export default function AuthPage() {
  return <AuthExperience isSupabaseLive={isSupabaseConfigured()} />;
}
