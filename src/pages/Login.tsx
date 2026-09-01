import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, Navigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserProfile } from '../lib/firestore';
import { useAuthStore } from '../stores';
import { Button, Card, CardContent, Input, Spinner } from '@heroui/react';

const loginSchema = z.object({
  email: z.email({ message: 'รูปแบบอีเมลไม่ถูกต้อง' }),
  password: z.string().min(6, { message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' }),
});

export default function Login() {
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { userProfile, setUser, setUserProfile } = useAuthStore();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: 'admin@admin.com',
      password: '@dm1n1234',
    },
    resolver: zodResolver(loginSchema),
  });

  // If already logged in and profile loaded, redirect automatically
  if (userProfile) {
    if (userProfile.role === 'owner') return <Navigate to="/dashboard" replace />;
    return <Navigate to="/pos" replace />;
  }

  const onSubmit = async (data: z.infer<typeof loginSchema>) => {
    try {
      setIsLoading(true);
      setError('');
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);

      const profile = await getUserProfile(userCredential.user.uid);

      if (profile) {
        setUser(userCredential.user);
        setUserProfile(profile);

        if (profile.role === 'admin' || profile.role === 'employee') {
          navigate('/pos');
        } else if (profile.role === 'owner') {
          navigate('/dashboard');
        } else {
          navigate('/');
        }
      } else {
        setError('ไม่พบข้อมูลผู้ใช้ในระบบ');
        auth.signOut();
      }
    } catch (err) {
      console.error('Login error:', err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      } else {
        setError('เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-frame flex min-h-screen flex-col items-center justify-center p-4">
      <Card variant="default" className="pos-card w-full max-w-md mx-auto overflow-hidden p-8">
        <CardContent className="p-8">
          <div className="text-center mb-8">
            <div className="brand-mark mx-auto mb-4" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <h1 className="text-3xl font-black text-[var(--pos-teal)]">miniPOS</h1>
            <p className="mt-2 text-sm font-medium text-[var(--pos-muted)]">ระบบจัดการร้านค้า</p>
          </div>

          {error && (
            <div className="mb-6 rounded-lg border border-red-100 bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--pos-muted)]">อีเมล</label>
              <Input
                type="email"
                fullWidth
                placeholder="example@email.com"
                {...register('email')}
                className={`pos-input ${errors.email ? 'border-red-500' : ''}`}
              />
              {errors.email && <p className="mt-1 text-sm text-red-500">{errors.email.message}</p>}
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--pos-muted)]">รหัสผ่าน</label>
              <Input
                type="password"
                fullWidth
                placeholder="•••••••"
                {...register('password')}
                className={`pos-input ${errors.password ? 'border-red-500' : ''}`}
              />
              {errors.password && <p className="mt-1 text-sm text-red-500">{errors.password.message}</p>}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isDisabled={isLoading}
              className="pos-btn-primary mt-4 min-h-12"
            >
              {isLoading ? (
                <>
                  <Spinner size="sm" color="current" /> กำลังเข้าสู่ระบบ...
                </>
              ) : (
                'เข้าสู่ระบบ'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
