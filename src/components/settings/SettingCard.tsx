import { Chip } from '@heroui/react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface SettingCardProps {
  icon: LucideIcon;
  color: string;
  label: string;
  desc: string;
  disabled?: boolean;
  onClick?: () => void;
}

export default function SettingCard({ icon: Icon, color, label, desc, disabled, onClick }: SettingCardProps) {
  const { t } = useTranslation();
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`pos-card-flat group flex flex-col items-start gap-3 p-5 text-left transition hover:shadow-md ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      <div className={`${color} flex h-12 w-12 items-center justify-center rounded-xl text-white transition group-hover:scale-110`}>
        <Icon size={24} />
      </div>
      <div>
        <h3 className="font-black text-[var(--pos-text)]">{label}</h3>
        <p className="mt-1 text-xs text-[var(--pos-muted)]">{desc}</p>
      </div>
      {disabled && (
        <Chip color="default" variant="soft" size="sm">{t('setting.comingSoon')}</Chip>
      )}
    </button>
  );
}
