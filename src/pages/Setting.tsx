import { useState } from 'react';
import { Store, Utensils, Users, Tablet, ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@heroui/react';
import SettingCard from '../components/settings/SettingCard';
import MenuManagement from '../components/settings/MenuManagement';
import BranchManagement from '../components/settings/BranchManagement';
import ComingSoon from '../components/settings/ComingSoon';

type Section = 'menu' | 'branch' | 'users' | 'devices';

export default function Setting() {
  const { t } = useTranslation();
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);

  const settingMenus: { id: Section; label: string; desc: string; icon: typeof Utensils; color: string; disabled?: boolean }[] = [
    { id: 'menu', label: t('setting.menuManage'), desc: t('setting.menuDesc'), icon: Utensils, color: 'bg-emerald-500' },
    { id: 'branch', label: t('setting.branchManage'), desc: t('setting.branchDesc'), icon: Store, color: 'bg-blue-500' },
    { id: 'users', label: t('setting.usersManage'), desc: t('setting.usersDesc'), icon: Users, color: 'bg-purple-500', disabled: true },
    { id: 'devices', label: t('setting.devicesManage'), desc: t('setting.devicesDesc'), icon: Tablet, color: 'bg-orange-500', disabled: true },
  ];

  const renderSection = () => {
    if (selectedSection === 'menu') return <MenuManagement />;
    if (selectedSection === 'branch') return <BranchManagement />;

    if (selectedSection === 'users' || selectedSection === 'devices') {
      const item = settingMenus.find(m => m.id === selectedSection)!;
      return <ComingSoon icon={item.icon} color={item.color} label={item.label} desc={item.desc} />;
    }

    return null;
  };

  return (
    <div className="min-h-full space-y-6 bg-[#f3f4ef] p-5 lg:p-8">
      <header>
        <h1 className="text-3xl font-black text-[var(--pos-text)]">{t('setting.title')}</h1>
        <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">{t('setting.subtitle')}</p>
      </header>

      <div className="space-y-6 lg:space-y-8">
        {selectedSection ? (
          <>
            <Button
              onPress={() => setSelectedSection(null)}
              variant="ghost"
              size="sm"
              className="mb-2 gap-1 font-bold text-[var(--pos-muted)] hover:text-[var(--pos-text)]"
            >
              <ArrowLeft size={16} /> {t('setting.back')}
            </Button>
            {renderSection()}
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {settingMenus.map(item => (
              <SettingCard
                key={item.id}
                icon={item.icon}
                color={item.color}
                label={item.label}
                desc={item.desc}
                disabled={item.disabled}
                onClick={() => !item.disabled && setSelectedSection(item.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
