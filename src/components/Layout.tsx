import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
  Menu, X, LayoutDashboard, ShoppingCart,
  ClipboardList, PieChart, DollarSign, Settings,
  LogOut, Store
} from 'lucide-react';
import { NumericFormat } from 'react-number-format';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { openShift as openShiftDB, closeShift as closeShiftDB, getActiveShift } from '../lib/firestore';
import { useAuthStore, useOnlineStore, useShiftStore } from '../stores';
import { toast } from 'sonner';
import {
  Button, Modal, ModalBackdrop,
  ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalBody, ModalFooter,
} from '@heroui/react';
import type { Role } from '../types';

interface MenuItemDef {
  path: string;
  label: string;
  icon: typeof ShoppingCart;
  roles: Role[];
}

const MENU_ITEMS: MenuItemDef[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'owner'] },
  { path: '/pos', label: 'Menu', icon: ShoppingCart, roles: ['admin', 'employee'] },
  { path: '/orders', label: 'Orders', icon: ClipboardList, roles: ['admin', 'employee'] },
  { path: '/summary', label: 'Accounting', icon: PieChart, roles: ['admin', 'employee'] },
  { path: '/expenses', label: 'Expenses', icon: DollarSign, roles: ['admin', 'owner'] },
  { path: '/setting', label: 'Settings', icon: Settings, roles: ['admin', 'owner'] },
];

function useLg() {
  const mql = typeof window !== 'undefined' ? window.matchMedia('(min-width:1024px)') : null;
  const [isLg, setIsLg] = useState(mql?.matches ?? true);

  useEffect(() => {
    if (!mql) return;
    const on = () => setIsLg(mql.matches);
    mql.addEventListener('change', on);
    return () => mql.removeEventListener('change', on);
  }, []);

  return isLg;
}

export default function Layout() {
  const isLg = useLg();
  const [isCollapsed, setIsCollapsed] = useState(!isLg);

  useEffect(() => {
    setIsCollapsed(!isLg);
  }, [isLg]);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [startingCash, setStartingCash] = useState('');

  const navigate = useNavigate();
  const { userProfile, logout: logoutStore } = useAuthStore();
  const { isOnline } = useOnlineStore();
  const { isOpen, currentShift, setCurrentShift, clearShift } = useShiftStore();

  const role = (userProfile?.role || 'employee') as Role;
  const visibleMenus = MENU_ITEMS.filter(item => item.roles.includes(role));
  const displayName = userProfile?.name || userProfile?.email?.split('@')[0] || 'Gladina Samantha';
  const displayRole = role === 'owner' ? 'Owner' : role === 'admin' ? 'Manager' : 'Waiter';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      logoutStore();
      clearShift();
      navigate('/login');
    } catch (err) {
      toast.error('ออกจากระบบไม่สำเร็จ');
    }
  };

  useEffect(() => {
    const branchId = userProfile?.branch_id;
    if (!branchId) return;

    const restoreActiveShift = async () => {
      try {
        const activeShift = await getActiveShift(branchId);
        if (activeShift) {
          setCurrentShift(activeShift);
        }
      } catch (err) {
        console.error('Failed to restore active shift:', err);
      }
    };

    restoreActiveShift();
  }, [userProfile?.branch_id, setCurrentShift]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingCash) return;
    try {
      const branchId = userProfile?.branch_id;
      if (!branchId) {
        toast.error('ไม่พบข้อมูลสาขา');
        return;
      }
      const existingShift = await getActiveShift(branchId);
      if (existingShift) {
        setCurrentShift(existingShift);
        setShowOpenModal(false);
        setStartingCash('');
        toast.success('ร้านเปิดอยู่แล้ว');
        navigate('/pos');
        return;
      }
      const result = await openShiftDB({
        branchId,
        userId: userProfile.uid ?? '',
        startingCash: Number(startingCash),
      });
      setCurrentShift({
        shift_id: result.shift_id,
        branch_id: branchId,
        status: 'active',
        starting_cash: Number(startingCash),
      });
      setShowOpenModal(false);
      setStartingCash('');
      toast.success('เปิดร้านสำเร็จ');
      navigate('/pos');
    } catch (err) {
      toast.error('เปิดร้านไม่สำเร็จ');
    }
  };

  const handleCloseShift = async () => {
    try {
      if (currentShift?.shift_id) {
        await closeShiftDB(currentShift.shift_id);
      }
      clearShift();
      setShowCloseModal(false);
      toast.success('ปิดร้านสำเร็จ');
      navigate('/summary');
    } catch (err) {
      toast.error('ปิดร้านไม่สำเร็จ');
    }
  };

  return (
    <div className="app-frame flex h-screen overflow-hidden p-3 text-[var(--pos-text)] md:p-5">
      {/* Sidebar */}
      <aside
        className={`pos-card flex flex-col overflow-hidden transition-all duration-300 ${
          isCollapsed ? 'w-20' : 'w-72'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--pos-border)] p-5">
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <div className="brand-mark" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className="text-2xl font-black tracking-normal text-[var(--pos-teal)]">miniPOS</span>
              <div
                className={`h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-red-500'}`}
                title={isOnline ? 'ออนไลน์' : 'ออฟไลน์'}
              />
            </div>
          )}
          <Button
            isIconOnly
            variant="ghost"
            size="sm"
            onPress={() => setIsCollapsed(!isCollapsed)}
            aria-label="Toggle sidebar"
            className="min-h-9 min-w-9 rounded-lg text-[var(--pos-muted)] hover:bg-[var(--pos-panel-soft)]"
          >
            {isCollapsed ? <Menu size={24} /> : <X size={24} />}
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto py-6">
          <ul className="space-y-3 px-3">
            {visibleMenus.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `flex min-h-12 items-center rounded-lg px-4 py-3 text-[15px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[var(--pos-yellow)] text-[#141712]'
                        : 'text-[var(--pos-muted)] hover:bg-[var(--pos-panel-soft)] hover:text-[var(--pos-teal-dark)]'
                    }`
                  }
                  title={isCollapsed ? item.label : ''}
                >
                  <item.icon size={22} className={isCollapsed ? 'mx-auto' : 'mr-4'} />
                  {!isCollapsed && <span>{item.label}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-4 border-t border-[var(--pos-border)] p-4">
          {!isCollapsed && (
            <div className="flex items-center gap-3 rounded-lg bg-[var(--pos-panel-soft)] p-3">
              <div className="grid h-11 w-11 place-items-center rounded-full bg-[#17231f] text-sm font-bold text-white">
                {initials || 'GS'}
              </div>
              <div className="min-w-0">
                <p className="truncate font-bold text-[var(--pos-text)]">{displayName}</p>
                <p className="text-xs font-medium text-[var(--pos-muted)]">{displayRole}</p>
              </div>
            </div>
          )}

          {!isOpen ? (
            <Button
              variant="primary"
              fullWidth
              onPress={() => setShowOpenModal(true)}
              className="pos-btn-teal min-h-11"
            >
              <Store size={20} />
              {!isCollapsed && 'เปิดร้าน'}
            </Button>
          ) : (
            <Button
              variant="danger"
              fullWidth
              onPress={() => setShowCloseModal(true)}
              className="min-h-11 rounded-lg font-bold text-white"
            >
              <Store size={20} />
              {!isCollapsed && 'ปิดร้าน'}
            </Button>
          )}

          <Button
            variant="ghost"
            fullWidth
            onPress={handleLogout}
            className="min-h-11 rounded-lg text-[var(--pos-muted)] hover:bg-[var(--pos-panel-soft)]"
          >
            <LogOut size={20} />
            {!isCollapsed && 'Logout'}
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative ml-3 flex-1 overflow-auto rounded-lg bg-[#f3f4ef] md:ml-5">
        <Outlet />
      </main>

      {/* Open Shift Modal */}
      {showOpenModal && (
      <Modal isOpen onOpenChange={setShowOpenModal}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader>
              <ModalHeading>เปิดร้าน</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setShowOpenModal(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>
            <form onSubmit={handleOpenShift}>
              <ModalBody>
                <NumericFormat
                  value={startingCash}
                  onValueChange={(values) => setStartingCash(values.value)}
                  thousandSeparator=","
                  allowNegative={false}
                  decimalScale={2}
                  placeholder="0.00"
                  className="pos-input w-full px-3 py-2 text-right text-lg"
                  required
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="secondary" onPress={() => setShowOpenModal(false)}>
                  ยกเลิก
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-teal" isDisabled={!startingCash}>
                  ยืนยันเปิดร้าน
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
      )}

      {/* Close Shift Modal */}
      {showCloseModal && (
      <Modal isOpen onOpenChange={setShowCloseModal}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader>
              <ModalHeading>ยืนยันการปิดร้าน</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setShowCloseModal(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>
            <ModalBody>
              <p className="text-gray-600">
                คุณแน่ใจหรือไม่ว่าต้องการปิดร้าน? ระบบจะสรุปยอดและนำคุณไปยังหน้าสรุปยอดกะ
              </p>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" onPress={() => setShowCloseModal(false)}>
                ยกเลิก
              </Button>
              <Button variant="danger" className="text-white" onPress={handleCloseShift}>
                ยืนยันปิดร้าน
              </Button>
            </ModalFooter>
          </ModalDialog>
        </ModalContainer>
      </Modal>
      )}
    </div>
  );
}
