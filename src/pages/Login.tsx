import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserProfile } from '../lib/firestore';
import { useAuthStore } from '../stores';
import { Button, Card, CardContent, Input, Spinner } from '@heroui/react';

export default function Login() {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { userProfile, setUser, setUserProfile } = useAuthStore();

  const loginSchema = z.object({
    email: z.email({ message: t('login.emailInvalid') }),
    password: z.string().min(6, { message: t('login.passwordTooShort') }),
  });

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
        setError(t('login.userNotFound'));
        auth.signOut();
      }
    } catch (err) {
      console.error('Login error:', err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError(t('login.invalidCredentials'));
      } else {
        setError(t('login.genericError'));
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
            <img src="/favicon.png" alt="" className="mx-auto mb-4 h-[128px] w-auto" />
            <p className="mt-2 text-sm font-medium text-[var(--pos-muted)]">{t('login.subtitle')}</p>
          </div>

          {error && (
            <div className="mb-6 rounded-lg border border-red-100 bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--pos-muted)]">{t('login.email')}</label>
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
              <label className="mb-2 block text-sm font-bold text-[var(--pos-muted)]">{t('login.password')}</label>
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
                  <Spinner size="sm" color="current" /> {t('login.loggingIn')}
                </>
              ) : (
                t('login.login')
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
