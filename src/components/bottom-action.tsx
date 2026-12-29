import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button, type ButtonVariant } from './button';
import { PAGE_LAYOUT_CONTAINER_CLASS } from './page-container';

export interface BottomActionConfig {
  label?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  form?: string;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  ariaLabel?: string;
  mobileOnly?: boolean;
  children?: ReactNode;
}

const BottomActionStateContext = createContext<BottomActionConfig | null>(null);
const BottomActionSetterContext = createContext<
  ((config: BottomActionConfig | null) => void) | null
>(null);

export function BottomActionProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<BottomActionConfig | null>(null);

  const setBottomAction = useCallback((next: BottomActionConfig | null) => {
    setConfig(next);
  }, []);

  return (
    <BottomActionSetterContext.Provider value={setBottomAction}>
      <BottomActionStateContext.Provider value={config}>
        {children}
      </BottomActionStateContext.Provider>
    </BottomActionSetterContext.Provider>
  );
}

export function useBottomAction(config: BottomActionConfig | null) {
  const setBottomAction = useContext(BottomActionSetterContext);

  useLayoutEffect(() => {
    if (!setBottomAction) return;
    setBottomAction(config);

    return () => {
      setBottomAction(null);
    };
  }, [setBottomAction, config]);
}

export function useBottomActionState(): BottomActionConfig | null {
  return useContext(BottomActionStateContext);
}

export function useHasBottomAction(): boolean {
  return useContext(BottomActionStateContext) !== null;
}

function BottomActionBarContent({
  config,
  alignWithSidebar = true,
}: {
  config: BottomActionConfig;
  alignWithSidebar?: boolean;
}) {
  return (
    <div
      data-testid="bottom-action"
      className={`bottom-action screen-only fixed bottom-0 right-0 left-0 ${
        alignWithSidebar ? 'lg:left-[var(--sidebar-width)]' : ''
      } ${
        config.mobileOnly ? 'lg:hidden' : ''
      } h-[calc(var(--sidebar-footer-height)+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-surface border-t border-border-base flex items-center z-30`.trim()}
    >
      <div className={PAGE_LAYOUT_CONTAINER_CLASS}>
        {config.children ? (
          config.children
        ) : (
          <Button
            type={config.type ?? 'button'}
            form={config.form}
            variant={config.variant ?? 'primary'}
            loading={config.loading}
            disabled={config.disabled}
            aria-label={config.ariaLabel}
            onClick={config.onClick}
            className="w-full min-h-[44px]"
          >
            {config.label}
          </Button>
        )}
      </div>
    </div>
  );
}

export function BottomActionSlot({
  alignWithSidebar = true,
}: {
  alignWithSidebar?: boolean;
}) {
  const config = useContext(BottomActionStateContext);
  if (!config) return null;
  return <BottomActionBarContent config={config} alignWithSidebar={alignWithSidebar} />;
}

/**
 * Komponen UI global yang selalu menempel tetap (fixed) di paling bawah layar,
 * sejajar dengan footer sidebar pada desktop dan menempel penuh di tepi bawah
 * pada seluler tanpa terangkat ke atas.
 */
export function BottomAction({
  label,
  onClick,
  type = 'button',
  form,
  loading = false,
  disabled = false,
  variant = 'primary',
  ariaLabel,
  mobileOnly = false,
  children,
}: BottomActionConfig) {
  const setBottomAction = useContext(BottomActionSetterContext);
  const hasProvider = setBottomAction !== null;

  const onClickRef = useRef(onClick);
  useLayoutEffect(() => {
    onClickRef.current = onClick;
  }, [onClick]);

  const stableOnClick = useMemo(
    () => (onClick ? () => onClickRef.current?.() : undefined),
    [Boolean(onClick)],
  );

  const config = useMemo<BottomActionConfig>(
    () => ({
      label,
      onClick: stableOnClick,
      type,
      form,
      loading,
      disabled,
      variant,
      ariaLabel,
      mobileOnly,
      children,
    }),
    [
      label,
      stableOnClick,
      type,
      form,
      loading,
      disabled,
      variant,
      ariaLabel,
      mobileOnly,
      children,
    ],
  );

  useLayoutEffect(() => {
    if (!setBottomAction) return;
    setBottomAction(config);

    return () => {
      setBottomAction(null);
    };
  }, [setBottomAction, config]);

  if (hasProvider) {
    return null;
  }

  return (
    <>
      <div
        aria-hidden="true"
        className={`screen-only shrink-0 h-[calc(var(--sidebar-footer-height)+env(safe-area-inset-bottom))] ${
          mobileOnly ? 'lg:hidden' : ''
        }`.trim()}
      />
      <BottomActionBarContent config={config} alignWithSidebar={false} />
    </>
  );
}
