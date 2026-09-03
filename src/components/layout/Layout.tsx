import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
  Menu, X, LayoutDashboard, ShoppingCart,
  ClipboardList, PieChart, DollarSign, Settings,
  LogOut, Store, Languages
} from 'lucide-react';
import { NumericFormat } from 'react-number-format';
import { signOut } from 'firebase/auth';
import { useTranslation } from 'react-i18next';
import { auth } from '../../lib/firebase';
import { openShift as openShiftDB, closeShift as closeShiftDB, getActiveShift, autoCloseStaleShift } from '../../lib/firestore';
import { useAuthStore, useOnlineStore, useShiftStore } from '../../stores';
import { toast } from 'sonner';
import {
  Button, Modal, ModalBackdrop,
  ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalBody, ModalFooter,
} from '@heroui/react';
import { LANGUAGES } from '../../i18n';
import type { Role } from '../../types';

interface MenuItemDef {
  path: string;
  labelKey: string;
  icon: typeof ShoppingCart;
  roles: Role[];
}

const MENU_ITEMS: MenuItemDef[] = [
  { path: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, roles: ['admin', 'owner'] },
  { path: '/pos', labelKey: 'nav.menu', icon: ShoppingCart, roles: ['admin', 'employee'] },
  { path: '/orders', labelKey: 'nav.orders', icon: ClipboardList, roles: ['admin', 'employee'] },
  { path: '/summary', labelKey: 'nav.accounting', icon: PieChart, roles: ['admin', 'employee'] },
  { path: '/expenses', labelKey: 'nav.expenses', icon: DollarSign, roles: ['admin', 'owner'] },
  { path: '/setting', labelKey: 'nav.settings', icon: Settings, roles: ['admin', 'owner'] },
];

export default function Layout() {
  const { t, i18n } = useTranslation();
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem('sidebar-collapsed') : null;
    return stored !== null ? stored === 'true' : true;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('sidebar-collapsed', String(isCollapsed));
    }
  }, [isCollapsed]);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [startingCash, setStartingCash] = useState('0');

  const navigate = useNavigate();
  const { userProfile, logout: logoutStore } = useAuthStore();
  const { isOnline } = useOnlineStore();
  const { isOpen, currentShift, setCurrentShift, clearShift } = useShiftStore();

  const role = (userProfile?.role || 'employee') as Role;
  const visibleMenus = MENU_ITEMS.filter(item => item.roles.includes(role));
  const displayName = userProfile?.name || userProfile?.email?.split('@')[0] || 'Gladina Samantha';
  const displayRole = role === 'owner' ? t('nav.owner') : role === 'admin' ? t('nav.manager') : t('nav.waiter');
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
      toast.error(t('layout.logoutError'));
    }
  };

  useEffect(() => {
    const branchId = userProfile?.branch_id;
    if (!branchId) return;

    const restoreActiveShift = async () => {
      try {
        const activeShift = await getActiveShift(branchId);
        if (!activeShift) return;
        // A shift left open past midnight is auto-closed so a fresh one opens.
        if (await autoCloseStaleActiveShift(activeShift)) {
          clearShift();
          return;
        }
        setCurrentShift(activeShift);
      } catch (err) {
        console.error('Failed to restore active shift:', err);
      }
    };

    restoreActiveShift();
  }, [userProfile?.branch_id, setCurrentShift, clearShift]);

  // Auto-close a shift that was left open past midnight (returns true when it closed).
  const autoCloseStaleActiveShift = async (shift: NonNullable<typeof currentShift>): Promise<boolean> => {
    const autoClosed = await autoCloseStaleShift(shift);
    if (autoClosed) toast.info(t('layout.shiftAutoClosed'));
    return autoClosed;
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingCash) return;
    try {
      const branchId = userProfile?.branch_id;
      if (!branchId) {
        toast.error(t('layout.noBranch'));
        return;
      }
      const existingShift = await getActiveShift(branchId);
      if (existingShift) {
        // A shift left open past midnight is auto-closed, then a fresh one opens.
        const autoClosed = await autoCloseStaleActiveShift(existingShift);
        if (!autoClosed) {
          setCurrentShift(existingShift);
          setShowOpenModal(false);
          setStartingCash('');
          toast.success(t('layout.storeAlreadyOpen'));
          navigate('/pos');
          return;
        }
        // autoClosed: fall through and open a fresh shift below.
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
      toast.success(t('layout.storeOpened'));
      navigate('/pos');
    } catch (err) {
      toast.error(t('layout.storeOpenFailed'));
    }
  };

  const handleCloseShift = async () => {
    try {
      if (currentShift?.shift_id) {
        await closeShiftDB(currentShift.shift_id);
      }
      clearShift();
      setShowCloseModal(false);
      toast.success(t('layout.storeClosed'));
      navigate('/summary');
    } catch (err) {
      toast.error(t('layout.storeCloseFailed'));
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
              <img src="/favicon.png" alt="" className="h-[34px] w-auto" />
              <span className="text-2xl font-black tracking-normal text-[var(--pos-teal)]">MINIPOS</span>
              <div
                className={`h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-red-500'}`}
                title={isOnline ? t('common.online') : t('common.offline')}
              />
            </div>
          )}
          <Button
            isIconOnly
            variant="ghost"
            size="sm"
            onPress={() => setIsCollapsed(!isCollapsed)}
            aria-label={t('common.toggleSidebar')}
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
                  title={isCollapsed ? t(item.labelKey) : ''}
                >
                  <item.icon size={22} className={isCollapsed ? 'mx-auto' : 'mr-4'} />
                  {!isCollapsed && <span>{t(item.labelKey)}</span>}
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

          {!isCollapsed && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--pos-border)] p-1.5">
              <Languages size={16} className="ml-2 shrink-0 text-[var(--pos-muted)]" />
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => i18n.changeLanguage(lang.code)}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                    i18n.language === lang.code
                      ? 'bg-[var(--pos-teal)] text-white'
                      : 'text-[var(--pos-muted)] hover:bg-[var(--pos-panel-soft)]'
                  }`}
                >
                  {lang.flag} {lang.label}
                </button>
              ))}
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
              {!isCollapsed && t('nav.openStore')}
            </Button>
          ) : (
            <Button
              variant="danger"
              fullWidth
              onPress={() => setShowCloseModal(true)}
              className="min-h-11 rounded-lg font-bold text-white"
            >
              <Store size={20} />
              {!isCollapsed && t('nav.closeStore')}
            </Button>
          )}

          <Button
            variant="ghost"
            fullWidth
            onPress={handleLogout}
            className="min-h-11 rounded-lg text-[var(--pos-muted)] hover:bg-[var(--pos-panel-soft)]"
          >
            <LogOut size={20} />
            {!isCollapsed && t('nav.logout')}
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
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{t('layout.openStore')}</ModalHeading>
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
                  {t('common.cancel')}
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-teal" isDisabled={!startingCash}>
                  {t('layout.confirmOpenStore')}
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
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{t('layout.confirmCloseStore')}</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setShowCloseModal(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>
            <ModalBody>
              <p className="text-gray-600">
                {t('layout.closeStoreMessage')}
              </p>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" onPress={() => setShowCloseModal(false)}>
                {t('common.cancel')}
              </Button>
              <Button variant="danger" className="text-white" onPress={handleCloseShift}>
                {t('layout.confirmClose')}
              </Button>
            </ModalFooter>
          </ModalDialog>
        </ModalContainer>
      </Modal>
      )}
    </div>
  );
}
