import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfettiProvider } from '@/components/confetti';
import { DeleteListDialog } from '@/components/delete-list-dialog';
import { ListMenu, type MenuAnchor } from '@/components/list-menu';
import { ListSettings } from '@/components/list-settings';
import { Settings } from '@/components/settings';
import { Sidebar } from '@/components/sidebar';
import { TaskDetail } from '@/components/task-detail';
import { Dropdown } from '@/components/dropdown';
import { PlanBoard } from '@/components/plan-board';
import { ProjectBoard } from '@/components/project-board';
import { ProjectSettings } from '@/components/project-settings';
import { ProgressCircle } from '@/components/progress-circle';
import { ReorderList } from '@/components/reorder-list';
import { TaskRow } from '@/components/task-row';
import { Tour } from '@/components/tour';
import { usePalette, WIDE_BREAKPOINT } from '@/constants/tally';
import { addDaysStr, prettyDate, weekLabel, weekStart } from '@/lib/dates';
import { movePlanDay, plansOf, plansPatch } from '@/lib/plan';
import { fractionOf, isDoneForToday, overallProgress } from '@/lib/progress';
import type { DateStr, Item } from '@/lib/types';
import { mergeOrder, SORT_MODES, sortRows, type SortMode } from '@/lib/reorder';
import {
  isRowDone,
  isSmartView,
  newItemDefaults,
  PLANNED_GROUPS,
  plannedGroup,
  rowsFor,
  visibleItems,
  SMART_VIEWS,
  type Row,
  type ViewId,
} from '@/lib/views';
import { shouldShowTour, TOUR } from '@/lib/tour';
import { useAuth } from '@/providers/auth';
import { DataProvider, useData } from '@/providers/data';
import { usePrefs } from '@/providers/prefs';

export default function Home() {
  const { user, needsVerification } = useAuth();
  if (!user) return <Redirect href="/sign-in" />;
  if (needsVerification) return <Redirect href="/verify-email" />;
  return (
    <DataProvider>
      <ConfettiProvider>
        <TallyScreen />
      </ConfettiProvider>
    </DataProvider>
  );
}

function TallyScreen() {
  const c = usePalette();
  const wide = useWindowDimensions().width >= WIDE_BREAKPOINT;
  const data = useData();
  const [view, setView] = useState<ViewId>('myday');
  const [drawer, setDrawer] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [editListId, setEditListId] = useState<string | null>(null);
  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const [deleteListId, setDeleteListId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ listId: string; anchor: MenuAnchor } | null>(null);
  const [settings, setSettings] = useState(false);

  // Intro tour: offered once to new accounts, replayable from Settings.
  const { prefs, loaded: prefsLoaded, setPrefs } = usePrefs();
  // Wide screens show the sidebar unless the user has collapsed it.
  const showSide = wide && !prefs.sidebarHidden;
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [tourChecked, setTourChecked] = useState(false);
  useEffect(() => {
    if (tourChecked || !data.ready || !prefsLoaded) return;
    setTourChecked(true);
    if (shouldShowTour(prefs.tourDone, data.items)) setTourStep(0);
  }, [tourChecked, data.ready, prefsLoaded, prefs.tourDone, data.items]);
  const goToTourStep = (i: number) => {
    setTourStep(i);
    setSelId(null);
    const v = TOUR[i].view;
    if (v) setView(v === 'list' ? (data.lists[0]?.id ?? 'nolist') : v);
  };
  const endTour = () => {
    setTourStep(null);
    setPrefs({ tourDone: true });
  };

  if (!data.ready) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  // A deleted list falls back to My Day.
  const current = isSmartView(view) || data.lists.some((l) => l.id === view) ? view : 'myday';
  const select = (v: ViewId) => {
    setView(v);
    setDrawer(false);
    setSelId(null);
  };
  const selected = data.items.find((i) => i.id === selId);
  const close = () => setSelId(null);
  const listById = (id: string | null) => data.lists.find((l) => l.id === id) ?? null;
  const openListMenu = (listId: string, anchor: MenuAnchor) => {
    setDrawer(false); // iOS can't show a modal on top of the drawer's modal
    setMenu({ listId, anchor });
  };
  const openSettings = () => {
    setDrawer(false); // iOS can't show a modal on top of the drawer's modal
    setSettings(true);
  };
  const deleting = listById(deleteListId);
  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteListId(null);
    if (current === deleting.id) select('myday');
    await data.deleteList(deleting.id);
  };

  return (
    <SafeAreaView style={[styles.fill, styles.app, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      {showSide && (
        <View style={styles.sideWide}>
          <Sidebar
            view={current}
            onSelect={select}
            onListMenu={openListMenu}
            onSettings={openSettings}
            onHide={() => setPrefs({ sidebarHidden: true })}
          />
        </View>
      )}
      <MainList
        view={current}
        onMenu={wide ? (showSide ? undefined : () => setPrefs({ sidebarHidden: false })) : () => setDrawer(true)}
        menuLabel={wide ? 'Show sidebar' : 'Open lists and views'}
        full={wide && !showSide}
        selId={selId}
        onOpen={(id) => setSelId(selId === id ? null : id)}
        onEditList={setEditListId}
        onEditProject={setEditProjectId}
      />
      {wide && selected && (
        <View style={[styles.detailWide, { backgroundColor: c.side, borderColor: c.line }]}>
          <TaskDetail item={selected} onClose={close} />
        </View>
      )}
      {!wide && (
        <Modal visible={!!selected} transparent animationType="slide" onRequestClose={close}>
          {/* Modals render outside the app root, so step dragging needs its own gesture root. */}
          <GestureHandlerRootView style={styles.sheetWrap}>
            <Pressable
              accessibilityRole="button"
              style={styles.scrim}
              onPress={close}
              accessibilityLabel="Close details"
            />
            <SafeAreaView style={[styles.sheet, { backgroundColor: c.side }]} edges={['bottom']}>
              {selected && <TaskDetail item={selected} onClose={close} />}
            </SafeAreaView>
          </GestureHandlerRootView>
        </Modal>
      )}
      {!wide && (
        <Modal visible={drawer} transparent animationType="fade" onRequestClose={() => setDrawer(false)}>
          <GestureHandlerRootView style={styles.drawerWrap}>
            <SafeAreaView style={[styles.drawer, { backgroundColor: c.side }]} edges={['top', 'bottom', 'left']}>
              <Sidebar view={current} onSelect={select} onListMenu={openListMenu} onSettings={openSettings} />
            </SafeAreaView>
            <Pressable
              accessibilityRole="button"
              style={styles.scrim}
              onPress={() => setDrawer(false)}
              accessibilityLabel="Close lists"
            />
          </GestureHandlerRootView>
        </Modal>
      )}
      <ListMenu
        anchor={menu?.anchor ?? null}
        onClose={() => setMenu(null)}
        onEdit={() => menu && setEditListId(menu.listId)}
        archived={!!listById(menu?.listId ?? null)?.archived}
        onArchive={() => {
          const l = menu && listById(menu.listId);
          if (l) data.updateList(l.id, { archived: l.archived ? undefined : true });
        }}
        onDelete={() => menu && setDeleteListId(menu.listId)}
      />
      <ListSettings
        list={listById(editListId)}
        onClose={() => setEditListId(null)}
        onDelete={(l) => setDeleteListId(l.id)}
      />
      <ProjectSettings
        project={data.projects.find((p) => p.id === editProjectId) ?? null}
        onClose={() => setEditProjectId(null)}
      />
      <Settings open={settings} onClose={() => setSettings(false)} onReplayTour={() => goToTourStep(0)} />
      {tourStep !== null && <Tour step={tourStep} onStep={goToTourStep} onDone={endTour} />}
      <DeleteListDialog
        list={deleting}
        taskCount={deleting ? data.items.filter((i) => i.listId === deleting.id).length : 0}
        onCancel={() => setDeleteListId(null)}
        onConfirm={confirmDelete}
      />
    </SafeAreaView>
  );
}

type MainProps = {
  view: ViewId;
  onMenu?: () => void;
  menuLabel: string;
  /** Sidebar collapsed on a wide screen: use the extra width. */
  full: boolean;
  selId: string | null;
  onOpen: (id: string) => void;
  onEditList: (listId: string) => void;
  onEditProject: (projectId: string) => void;
};

/** The next day the item is planned for (today or later), else its latest past one. */
function nextPlan(item: Item, today: DateStr): DateStr | undefined {
  const days = [...plansOf(item)].sort();
  return days.find((d) => d >= today) ?? days[days.length - 1];
}

function MainList({ view, onMenu, menuLabel, full, selId, onOpen, onEditList, onEditProject }: MainProps) {
  const c = usePalette();
  const { lists, items: allItems, today, completions, progress, addItem, addProject, updateItem, toggle, toggleStep } = useData();
  const [showDone, setShowDone] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [planWeekStart, setPlanWeekStart] = useState(() => weekStart(today));
  const thisWeek = weekStart(today);
  const { prefs, setPrefs } = usePrefs();
  const listSortMode: SortMode = prefs.listSort?.[view] ?? 'custom';
  const sortMode: SortMode = view === 'myday' ? (prefs.mydaySort ?? 'custom') : listSortMode;
  // A day's saved order; today's falls back to the older My Day-only order.
  const orderOf = (date: DateStr) => prefs.dayOrder?.[date] ?? (date === today ? prefs.mydayOrder : undefined) ?? [];
  const [draft, setDraft] = useState('');
  const [repeat, setRepeat] = useState(false);
  // Habits always adds habits; Scheduled only shows dated one-offs, so a habit added there would vanish.
  // Plan only shows one-off tasks with a work day, so the same applies there.
  const canRepeat = view !== 'habits' && view !== 'planned' && view !== 'plan' && view !== 'projects';
  const addsHabit = view === 'habits' || (canRepeat && repeat);

  const items = visibleItems(view, allItems, lists);
  const list = lists.find((l) => l.id === view);
  const title = SMART_VIEWS.find((s) => s.id === view)?.name ?? list?.name ?? '';
  const subtitle =
    view === 'myday'
      ? prettyDate(today)
      : view === 'habits'
        ? 'Everything that repeats, with current streaks'
        : view === 'plan'
          ? weekLabel(planWeekStart)
          : view === 'projects'
            ? 'Tasks from any list, grouped toward a goal'
            : (list?.description ?? '');

  const rows = rowsFor(view, items, today, completions);
  // "Done for today" tasks sit in the Completed section until tomorrow.
  const finished = (r: Row) => isRowDone(r, completions) || isDoneForToday(r.item, today);
  // My Day's pie: every task counts, partly done ones for their share.
  const dayProgress =
    view === 'myday'
      ? overallProgress(rows.map((r) => fractionOf(r.item, r.date, finished(r), progress)))
      : null;
  const open = rows.filter((r) => !finished(r));
  const done = rows.filter(finished);

  const renderRow = (r: Row, compact = false) => (
    <TaskRow
      key={`${r.item.id}|${r.date ?? ''}`}
      row={r}
      done={isRowDone(r, completions)}
      today={today}
      completions={completions}
      progress={progress}
      list={view === r.item.listId ? undefined : lists.find((l) => l.id === r.item.listId)}
      selected={selId === r.item.id}
      onPress={() => onOpen(r.item.id)}
      onToggle={() => toggle(r.item, r.date)}
      onDue={(due) => updateItem(r.item.id, { due })}
      onPlan={(days) => updateItem(r.item.id, plansPatch(days))}
      onRename={(title) => updateItem(r.item.id, { title })}
      onProgress={(progress) => updateItem(r.item.id, { progress })}
      onToggleStep={(stepId) => toggleStep(r.item, stepId, r.date)}
      compact={compact}
      tint={view === 'plan' || view === 'myday' ? lists.find((l) => l.id === r.item.listId)?.color : undefined}
    />
  );

  let body: React.ReactNode;
  if (view === 'planned') {
    body = PLANNED_GROUPS.map((g) => {
      const rs = open.filter((r) => r.item.due && plannedGroup(r.item.due, today) === g);
      if (!rs.length) return null;
      return (
        <View key={g} style={styles.gap}>
          <Text style={[styles.group, { color: c.muted }]} role="heading" aria-level={2} aria-label={g}>
            {g.toUpperCase()}
          </Text>
          {rs.map((r) => renderRow(r))}
        </View>
      );
    });
  } else if (view === 'plan') {
    body = (
      <PlanBoard
        items={items}
        today={today}
        weekStart={planWeekStart}
        renderRow={(item, compact) => renderRow({ item, date: null, late: false }, compact)}
        onMove={(id, from, to) => {
          const item = items.find((i) => i.id === id);
          if (item) updateItem(id, plansPatch(movePlanDay(plansOf(item), from, to)));
        }}
        order={prefs.dayOrder ?? {}}
        onReorder={(date, keys) =>
          setPrefs({ mydaySort: 'custom', dayOrder: { ...prefs.dayOrder, [date]: mergeOrder(orderOf(date), keys) } })
        }
        onDragging={setDragging}
      />
    );
  } else if (view === 'projects') {
    body = <ProjectBoard renderRow={(r) => renderRow(r)} onEdit={onEditProject} onDragging={setDragging} />;
  } else if (view === 'myday') {
    // My Day: sorted by the chosen mode; drag a task to set your own order (switches the sort to "My order").
    const keyOf = (r: Row) => `${r.item.id}|${r.date ?? ''}`;
    const sorted = sortRows(
      open.map((r) => ({
        row: r,
        key: keyOf(r),
        title: r.item.title,
        due: r.item.due,
        planned: nextPlan(r.item, today),
        created: r.item.createdAt?.toMillis?.(),
      })),
      sortMode,
      orderOf(today),
    );
    body = (
      <ReorderList
        entries={sorted.map((s) => ({ key: s.key, render: () => renderRow(s.row) }))}
        onReorder={(keys) => setPrefs({ mydaySort: 'custom', dayOrder: { ...prefs.dayOrder, [today]: keys } })}
        onDragging={setDragging}
      />
    );
  } else if (list) {
    // A list: sorted by its chosen mode; dragging sets its own order (switches its sort to "My order").
    const sorted = sortRows(
      open.map((r) => ({
        row: r,
        key: r.item.id,
        title: r.item.title,
        due: r.item.due,
        planned: nextPlan(r.item, today),
        created: r.item.createdAt?.toMillis?.(),
      })),
      listSortMode,
      prefs.listOrder?.[list.id] ?? [],
    );
    body = (
      <ReorderList
        entries={sorted.map((s) => ({ key: s.key, render: () => renderRow(s.row) }))}
        onReorder={(keys) =>
          setPrefs({
            listSort: { ...prefs.listSort, [list.id]: 'custom' },
            listOrder: { ...prefs.listOrder, [list.id]: keys },
          })
        }
        onDragging={setDragging}
      />
    );
  } else body = open.map((r) => renderRow(r));

  const add = async () => {
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    if (view === 'projects') return void (await addProject(t));
    await addItem({
      ...newItemDefaults(view, today, addsHabit),
      title: t,
    } as Parameters<typeof addItem>[0]);
  };

  return (
    // Clicking anywhere in the main area that isn't a task closes the open task's details.
    <Pressable
      style={[styles.mainWrap, { cursor: 'auto' } as object]}
      role="main"
      aria-label={title}
      accessible={false}
      focusable={false}
      tabIndex={-1}
      onPress={() => selId && onOpen(selId)}>
      <KeyboardAvoidingView
        style={[
          styles.fill,
          styles.main,
          (view === 'plan' || full) && styles.mainWide,
          full && view === 'plan' && styles.mainFull,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.head}>
          {onMenu && (
            <Pressable
              onPress={onMenu}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={menuLabel}
              style={styles.menu}>
              <Text style={{ color: c.ink, fontSize: 22 }}>☰</Text>
            </Pressable>
          )}
          <View style={styles.fill}>
            <View style={styles.titleRow}>
              <Text style={[styles.h1, { color: list?.color ?? c.ink }]} role="heading" aria-level={1}>
                {title}
              </Text>
              {dayProgress && dayProgress.total > 0 && (
                <View
                  style={styles.dayPie}
                  role="img"
                  aria-label={`${Math.round(dayProgress.fraction * 100)}% of today done, ${dayProgress.done} of ${dayProgress.total} tasks complete`}>
                  <ProgressCircle size={26} fraction={dayProgress.fraction} color={c.accent} ring={c.line} />
                  <Text style={[styles.dayPieText, { color: c.muted }]} aria-hidden>
                    {dayProgress.done} of {dayProgress.total} done
                  </Text>
                </View>
              )}
              {list && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onEditList(list.id)}
                  hitSlop={10}
                  accessibilityLabel="List settings"
                  style={[styles.edit, { backgroundColor: c.accentSoft }]}>
                  <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>Edit</Text>
                </Pressable>
              )}
            </View>
            {!!subtitle && <Text style={{ color: c.muted, marginTop: 4 }}>{subtitle}</Text>}
          </View>
          {view === 'plan' && (
            <View style={styles.weekNav} role="toolbar" aria-label="Choose week">
              <Pressable
                onPress={() => setPlanWeekStart(addDaysStr(planWeekStart, -7))}
                accessibilityRole="button"
                accessibilityLabel="Previous week"
                style={({ hovered }) => [
                  styles.weekBtn,
                  { borderColor: c.line, backgroundColor: hovered ? c.accentSoft : c.panel },
                ]}>
                <Ionicons name="chevron-back" size={18} color={c.ink} />
              </Pressable>
              <Pressable
                onPress={() => setPlanWeekStart(thisWeek)}
                disabled={planWeekStart === thisWeek}
                accessibilityRole="button"
                accessibilityLabel="Go to this week"
                style={({ hovered }) => [
                  styles.weekBtn,
                  styles.weekToday,
                  { borderColor: c.line, backgroundColor: hovered ? c.accentSoft : c.panel },
                  planWeekStart === thisWeek && { opacity: 0.5 },
                ]}>
                <Text style={{ color: c.ink, fontSize: 13, fontWeight: '600' }}>This week</Text>
              </Pressable>
              <Pressable
                onPress={() => setPlanWeekStart(addDaysStr(planWeekStart, 7))}
                accessibilityRole="button"
                accessibilityLabel="Next week"
                style={({ hovered }) => [
                  styles.weekBtn,
                  { borderColor: c.line, backgroundColor: hovered ? c.accentSoft : c.panel },
                ]}>
                <Ionicons name="chevron-forward" size={18} color={c.ink} />
              </Pressable>
            </View>
          )}
          {list && (
            <View style={styles.sort}>
              <Text style={{ color: c.muted, fontSize: 13 }}>Sort</Text>
              <Dropdown
                label={`Sort ${list.name}`}
                value={listSortMode}
                options={SORT_MODES}
                onChange={(m) => setPrefs({ listSort: { ...prefs.listSort, [list.id]: m } })}
              />
            </View>
          )}
          {view === 'myday' && (
            <View style={styles.sort}>
              <Text style={{ color: c.muted, fontSize: 13 }}>Sort</Text>
              <Dropdown
                label="Sort My Day"
                value={sortMode}
                options={SORT_MODES}
                onChange={(mydaySort) => setPrefs({ mydaySort })}
              />
            </View>
          )}
        </View>

        <View style={[styles.add, { backgroundColor: c.panel, shadowColor: c.ink }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            submitBehavior="submit"
            placeholder={view === 'projects' ? 'New project' : addsHabit ? 'Add a daily habit' : 'Add a task'}
            accessibilityLabel={view === 'projects' ? 'New project name' : addsHabit ? 'New daily habit' : `New task in ${title}`}
            accessibilityHint="Type a task and press Enter to add it"
            placeholderTextColor={c.muted}
            style={[styles.addInput, { color: c.ink }]}
          />
          {canRepeat && (
            <Pressable
              onPress={() => setRepeat(!repeat)}
              accessibilityRole="switch"
              accessibilityState={{ checked: repeat }}
              accessibilityLabel="Repeat daily"
              style={[styles.repeat, { backgroundColor: repeat ? c.accent : c.accentSoft }]}>
              <Text
                style={{
                  color: repeat ? '#fff' : c.accent,
                  fontWeight: '600',
                  fontSize: 13,
                }}>
                ↻ Repeat
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={add}
            style={[styles.btn, { backgroundColor: c.accent }]}
            accessibilityRole="button"
            accessibilityLabel={view === 'projects' ? 'Add project' : addsHabit ? 'Add habit' : 'Add task'}>
            <Text style={styles.btnText}>Add</Text>
          </Pressable>
        </View>
        <ScrollView
          style={[styles.fill, styles.listBleed]}
          contentContainerStyle={[styles.gap, styles.listPad]}
          scrollEnabled={!dragging}
          keyboardShouldPersistTaps="handled">
          {body}
          {!open.length && view !== 'plan' && view !== 'projects' && (
            <Text style={[styles.empty, { color: c.muted }]} role="status">
              {view === 'myday' ? 'All clear for today.' : 'Nothing here yet — add a task above.'}
            </Text>
          )}
          {done.length > 0 && view !== 'projects' && (
            <>
              <Pressable
                onPress={() => setShowDone(!showDone)}
                accessibilityRole="button"
                accessibilityLabel={`Completed, ${done.length} ${done.length === 1 ? 'task' : 'tasks'}`}
                accessibilityState={{ expanded: showDone }}>
                <Text style={[styles.group, { color: c.muted }]}>
                  {showDone ? '▾' : '▸'} COMPLETED {done.length}
                </Text>
              </Pressable>
              {showDone && done.map((r) => renderRow(r))}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  app: { flexDirection: 'row' },
  sideWide: { width: 260 },
  // Modal contents use absolute fill: react-native-web's Modal doesn't stretch flex: 1 children.
  drawerWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row' },
  sheetWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' },
  drawer: { width: 280 },
  detailWide: { width: 340, borderLeftWidth: 1 },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  // The screen is a row, so centre the column horizontally from a wrapper (alignSelf would centre it vertically).
  mainWrap: { flex: 1, alignItems: 'center' },
  main: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    maxWidth: 900,
    width: '100%',
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, zIndex: 30 },
  menu: { paddingTop: 4 },
  sort: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingTop: 8, zIndex: 30 },
  // The week needs more room than a single list.
  mainWide: { maxWidth: 1400 },
  mainFull: { maxWidth: 1800 },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  weekBtn: {
    height: 32,
    minWidth: 32,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekToday: { paddingHorizontal: 8 },
  dayPie: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayPieText: { fontSize: 13, fontVariant: ['tabular-nums'] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  edit: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  gap: { gap: 8 },
  // Bleed into the column's side padding so the scrollbar sits at its edge, not over rows.
  listPad: { paddingTop: 16, paddingBottom: 16, paddingHorizontal: 16 },
  listBleed: { marginHorizontal: -16 },
  group: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.7,
    marginTop: 16,
    marginBottom: 0,
    marginHorizontal: 4,
  },
  empty: { textAlign: 'center', paddingVertical: 32 },
  add: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 8,
    paddingRight: 8,
    paddingLeft: 16,
    marginTop: 16,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  addInput: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 4 },
  repeat: { borderRadius: 8, paddingHorizontal: 8, justifyContent: 'center' },
  btn: { borderRadius: 8, paddingHorizontal: 16, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '600' },
});
