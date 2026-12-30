import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_MODAL_MEDIA_QUERY,
  getModalContainerClassName,
  getModalPanelClassName,
  getModalPanelMotion,
  getModalScrimClassName,
  getModalScrimMotion,
  shouldDismissModalOnBackdropClick,
} from './modal-config';

test('uses sm breakpoint boundary for mobile bottom sheet detection', () => {
  assert.equal(MOBILE_MODAL_MEDIA_QUERY, '(max-width: 639px)');
});

test('mobile modal renders as bottom-anchored sheet without drag line', () => {
  const container = getModalContainerClassName(true);
  const scrim = getModalScrimClassName(true);
  const panelWithFooter = getModalPanelClassName(true, 'md', true);
  const panelWithoutFooter = getModalPanelClassName(true, 'md', false);

  assert.match(container, /items-end/);
  assert.match(container, /p-0/);
  assert.match(scrim, /bg-black\/15/);
  assert.match(scrim, /backdrop-blur-/);
  assert.match(panelWithFooter, /rounded-t-2xl/);
  assert.match(panelWithFooter, /rounded-b-none/);
  assert.match(panelWithFooter, /w-full/);
  assert.doesNotMatch(panelWithFooter, /pb-\[env\(safe-area-inset-bottom\)\]/);
  assert.match(panelWithoutFooter, /pb-\[env\(safe-area-inset-bottom\)\]/);
});

test('desktop modal renders as centered dialog respecting requested size', () => {
  const container = getModalContainerClassName(false);
  const panelSm = getModalPanelClassName(false, 'sm', true);
  const panelXl = getModalPanelClassName(false, 'xl', false);

  assert.match(container, /items-center/);
  assert.match(panelSm, /max-w-md/);
  assert.match(panelSm, /rounded-lg/);
  assert.match(panelXl, /max-w-4xl/);
});

test('mobile motion slides sheet smoothly up on enter and down on exit', () => {
  const panel = getModalPanelMotion(true, false);
  const scrim = getModalScrimMotion(true, false);

  assert.deepEqual(panel.initial, { y: '100%' });
  assert.equal((panel.animate as { y: number }).y, 0);
  assert.equal((panel.exit as { y: string }).y, '100%');
  assert.equal((scrim.initial as { opacity: number }).opacity, 0);
  assert.equal((scrim.animate as { opacity: number }).opacity, 1);
  assert.equal((scrim.exit as { opacity: number }).opacity, 0);
});

test('reduced motion uses near-instant opacity fade without slide', () => {
  const panel = getModalPanelMotion(true, true);
  const scrim = getModalScrimMotion(true, true);

  assert.deepEqual(panel.initial, { opacity: 0 });
  assert.deepEqual(panel.exit, { opacity: 0 });
  assert.equal((panel.transition as { duration: number }).duration, 0.01);
  assert.equal((scrim.transition as { duration: number }).duration, 0.01);
});

test('backdrop click dismisses modal only when outside card and not dragged from inside', () => {
  assert.equal(
    shouldDismissModalOnBackdropClick({
      closeOnBackdropClick: true,
      startedInsidePanel: false,
      isBackdropTarget: true,
    }),
    true,
  );
  assert.equal(
    shouldDismissModalOnBackdropClick({
      closeOnBackdropClick: true,
      startedInsidePanel: true,
      isBackdropTarget: true,
    }),
    false,
  );
  assert.equal(
    shouldDismissModalOnBackdropClick({
      closeOnBackdropClick: true,
      startedInsidePanel: false,
      isBackdropTarget: false,
    }),
    false,
  );
  assert.equal(
    shouldDismissModalOnBackdropClick({
      closeOnBackdropClick: false,
      startedInsidePanel: false,
      isBackdropTarget: true,
    }),
    false,
  );
});

