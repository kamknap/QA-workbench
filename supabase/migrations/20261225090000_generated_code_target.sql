-- Stage 4B: desktop and mobile code generation (SPEC 5.6).
-- The target names the app kind exactly (Electron and Windows are both desktop,
-- Android and iOS both mobile); platform and framework follow from it.
alter table public.generated_code
  add column target text not null default 'web'
    check (target in ('web', 'windows', 'electron', 'android', 'ios'));

alter table public.generated_code
  add constraint generated_code_target_matches check (
    (target = 'web' and platform = 'web' and framework = 'playwright')
    or (target = 'electron' and platform = 'desktop' and framework = 'playwright')
    or (target = 'windows' and platform = 'desktop' and framework = 'pywinauto')
    or (target in ('android', 'ios') and platform = 'mobile' and framework = 'appium')
  );

alter table public.generated_code alter column target drop default;
