import { Chip } from '@heroui/react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ComingSoonProps {
  icon: LucideIcon;
  color: string;
  label: string;
  desc: string;
}

export default function ComingSoon({ icon: Icon, color, label, desc }: ComingSoonProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className={`${color} mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white`}>
        <Icon size={32} />
      </div>
      <h2 className="text-xl font-black text-[var(--pos-text)]">{label}</h2>
      <p className="mt-2 text-sm text-[var(--pos-muted)]">{desc}</p>
      <Chip color="warning" variant="soft" size="sm" className="mt-4">{t('setting.inDevelopment')}</Chip>
    </div>
  );
}
