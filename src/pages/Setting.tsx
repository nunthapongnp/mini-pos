import { useState } from 'react';
import { Store, Utensils, Users, Tablet, ArrowLeft } from 'lucide-react';
import { Button } from '@heroui/react';
import SettingCard from '../components/settings/SettingCard';
import MenuManagement from '../components/settings/MenuManagement';
import BranchManagement from '../components/settings/BranchManagement';
import ComingSoon from '../components/settings/ComingSoon';

type Section = 'menu' | 'branch' | 'users' | 'devices';

const settingMenus: { id: Section; label: string; desc: string; icon: typeof Utensils; color: string; disabled?: boolean }[] = [
  { id: 'menu', label: 'จัดการเมนู', desc: 'เพิ่ม แก้ไข ลบเมนู และจัดการสถานะ', icon: Utensils, color: 'bg-emerald-500' },
  { id: 'branch', label: 'จัดการสาขา', desc: 'จัดการข้อมูลสาขา รหัสสาขา พร้อมเพย์', icon: Store, color: 'bg-blue-500' },
  { id: 'users', label: 'จัดการผู้ใช้', desc: 'จัดการสิทธิ์ผู้ใช้งานระบบ', icon: Users, color: 'bg-purple-500', disabled: true },
  { id: 'devices', label: 'จัดการอุปกรณ์', desc: 'เชื่อมต่อและจัดการอุปกรณ์ POS', icon: Tablet, color: 'bg-orange-500', disabled: true },
];

export default function Setting() {
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);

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
        <h1 className="text-3xl font-black text-[var(--pos-text)]">Settings</h1>
        <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">จัดการเมนู สาขา และข้อมูลรับชำระเงิน</p>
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
              <ArrowLeft size={16} /> กลับ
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
