import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { EXPERIENCE } from '@/components/ProfileForm';
import { Btn, Chips, confirm, Empty, Field, go, Head, List, Loading, Note, Panel, Row, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { addDays, ago, classOptions, FEDERATIONS, fmt, LIFT_SHORT, LIFTS, rankFor, validYmd, ymd, type Equipment, type Lift, nowMs } from '@/engine';
import { client, rpc, syncNow, useAccount } from '@/services/account';
import { useApp, useProfile, useUnit } from '@/store';
import { c, LIFT_TEXT } from '@/theme';

interface Card { id: string; handle: string; name: string; me: boolean; visible: boolean; relation: 'friend' | 'sent' | 'received' | 'none'; following: boolean; country?: string; weight_class?: string; equipment?: Equipment; experience?: keyof typeof EXPERIENCE; level_xp?: number; bodyweight?: number; records?: Partial<Record<Lift, number>> }
interface BoardRow { rank: number; id: string; me: boolean; name: string; handle: string; country?: string; weight_class?: string; equipment?: string; sex?: string; value: number; total?: number }
interface Group { id: string; name: string; kind: 'group' | 'gym'; code: string; members: number; mine: boolean }
interface Post { id: number; kind: string; body: { title?: string; text?: string; top?: string[] }; at: string; me: boolean; name: string; handle: string }
interface Challenge { id: string; title: string; metric: 'sessions' | 'volume' | 'improvement'; kind: 'monthly' | 'battle'; starts: string; ends: string; mine: boolean; joined: boolean; board: { name: string; me: boolean; value: number | null }[] }

const BOARDS = [
  { v: 'dots', label: 'DOTS', note: 'Total adjusted for bodyweight and category.', f: (x: number) => x.toFixed(1) }, { v: 'gl', label: 'IPF GL', note: 'IPF GL points, classic or equipped.', f: (x: number) => x.toFixed(1) }, { v: 'relative', label: 'Relative', note: 'Total divided by bodyweight.', f: (x: number) => `${x.toFixed(2)}x` },
  { v: 'total', label: 'SBD total', note: 'Absolute totals. Filter by class and category to compare fairly.', f: (x: number) => `${x} kg` }, { v: 'squat', label: 'Squat progress', note: 'Estimated max, last 30 days against the 90 before.', f: (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%` }, { v: 'bench', label: 'Bench progress', note: 'Estimated max, last 30 days against the 90 before.', f: (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%` }, { v: 'deadlift', label: 'Deadlift progress', note: 'Estimated max, last 30 days against the 90 before.', f: (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%` },
  { v: 'improvement', label: 'Monthly improvement', note: 'Average of the three lifts.', f: (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%` }, { v: 'consistency', label: 'Consistency', note: 'Weeks trained out of the last eight.', f: (x: number) => `${Math.round(x)}%` },
] as const;

export default function Community() {
  const user = useAccount((s) => s.user);
  const demo = useApp((s) => s.space === 'demo');
  const [me, setMe] = useState<{ handle: string; id: string } | null | undefined>(undefined);
  const [tab, setTab] = useState('board');
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setErr(null);
    try {
      await syncNow();
      const m = await rpc<{ handle: string; id: string } | null>('social_me');
      if (m) await rpc('refresh_me');
      setMe(m);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user && !demo) void load();
  }, [user, demo, load]);
  let body;
  if (!client) body = <Empty icon="users" title="Community needs a server" text="This build is not connected to one. Connect Supabase as described in the README. Everything else works without it." />;
  else if (demo) body = <Empty icon="users" title="Not available in the demo" text="The community only ever shows real people." />;
  else if (!user) body = <Empty icon="users" title="Sign in to join" text="Optional. Nothing is shared unless you choose to." action="Sign in" onPress={() => go('/auth')} />;
  else if (err) body = <Empty icon="warn" title="Could not connect" text={err} action="Try again" onPress={() => void load()} />;
  else if (me === undefined) body = <Loading text="Connecting" />;
  else if (!me) body = <Empty icon="users" title="Create your community profile" text="Pick a handle and choose what others can see. It starts private." action="Set up" onPress={() => go('/privacy')} />;
  else
    body = (
      <>
        <Chips wrap={false} options={[{ v: 'board', label: 'Leaderboards' }, { v: 'feed', label: 'Feed' }, { v: 'friends', label: 'Friends' }, { v: 'groups', label: 'Groups' }, { v: 'challenges', label: 'Challenges' }]} value={tab} onChange={setTab} />
        {tab === 'board' ? <Board /> : tab === 'feed' ? <Feed /> : tab === 'friends' ? <Friends /> : tab === 'groups' ? <Groups /> : <Challenges />}
        <Btn small kind="ghost" icon="lock" title={`@${me.handle}, privacy`} onPress={() => go('/privacy')} style={{ alignSelf: 'flex-start' }} />
      </>
    );
  return <Screen title="Community" narrow tint={c.orange}>{body}</Screen>;
}

function useRemote<T>(name: string, args: object = {}) {
  const key = name + JSON.stringify(args);
  // Each result remembers what it was asked for, so a board never shows another board's numbers.
  const [got, setGot] = useState<{ key: string; data: T | null; err: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    rpc<T>(name, JSON.parse(key.slice(name.length)) as object).then((x) => live && setGot({ key, data: x, err: null }), (e: Error) => live && setGot({ key, data: null, err: e.message }));
    return () => { live = false; };
  }, [name, key, tick]);
  const load = useCallback(() => setTick((t) => t + 1), []);
  const cur = got?.key === key ? got : null;
  return { data: cur?.data ?? null, err: cur?.err ?? null, load };
}
const Fail = ({ err, load }: { err: string; load: () => void }) => <Empty icon="warn" title="Could not load" text={err} action="Try again" onPress={load} />;
const act = (p: Promise<unknown>, done: () => void, msg?: string) => p.then(() => { if (msg) toast(msg); done(); }, (e: Error) => toast(e.message, 'bad'));

function Rows({ rows, f }: { rows: BoardRow[]; f: (x: number) => string }) {
  const u = useUnit();
  if (!rows.length) return <Empty icon="trophy" title="Nobody here yet" text="Only people who chose to appear and match these filters are listed. Turn on leaderboards in Privacy to join." action="Privacy" onPress={() => go('/privacy')} />;
  return <List>{rows.map((r, i) => <Row key={r.id} title={r.name} color={r.me ? c.orange : undefined} sub={[`@${r.handle}`, r.weight_class && `${r.weight_class} kg`, r.sex && (r.sex === 'male' ? "men's" : "women's"), r.equipment, r.country, r.total ? `total ${fmt(Number(r.total), u)}` : ''].filter(Boolean).join(', ')} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><T k="num" size={22} color={r.me ? c.orange : undefined}>{f(Number(r.value))}</T><T k="num" size={18} color={Number(r.rank) <= 3 ? '#F5B13D' : c.mute} style={{ width: 30, textAlign: 'right' }}>{r.rank}</T></View>} last={i === rows.length - 1} />)}</List>;
}
function Board() {
  const me = useProfile();
  const [cat, setCat] = useState<string>('dots');
  const [f, setF] = useState<Record<string, string | undefined>>({});
  const [open, setOpen] = useState(false);
  const b = BOARDS.find((x) => x.v === cat)!;
  const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const { data, err, load } = useRemote<BoardRow[]>('leaderboard', { category: cat, f: clean });
  const tog = (k: string, v: string) => setF({ ...f, [k]: f[k] === v ? undefined : v });
  const fed = FEDERATIONS.find((x) => x.id === me.federation) ?? FEDERATIONS[0];
  return (
    <>
      <Chips wrap={false} options={BOARDS.map((x) => ({ v: x.v as string, label: x.label }))} value={cat} onChange={setCat} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T k="small" style={{ flex: 1 }}>{b.note} Calculated on the server from synced sets.</T><Btn small kind="ghost" title={Object.keys(clean).length ? `Filters (${Object.keys(clean).length})` : 'Filters'} onPress={() => setOpen(true)} /></View>
      {err ? <Fail err={err} load={load} /> : !data ? <Loading /> : <Rows rows={data} f={b.f} />}
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters" footer={<View style={{ flexDirection: 'row', gap: 10 }}><Btn title="Clear" kind="ghost" style={{ flex: 1 }} onPress={() => setF({})} /><Btn title="Show" style={{ flex: 1 }} onPress={() => setOpen(false)} /></View>}>
        <Chips options={[{ v: 'true', label: 'Friends only' }]} value={f.friends} onChange={(v) => tog('friends', v)} />
        <T k="strong">Category</T><Chips options={[{ v: 'male', label: "Men's" }, { v: 'female', label: "Women's" }]} value={f.sex} onChange={(v) => setF({ ...f, sex: f.sex === v ? undefined : v, weight_class: undefined })} />
        <T k="strong">Weight class</T><Chips options={[...new Set(f.sex ? classOptions(fed, f.sex as 'male') : [...classOptions(fed, 'female'), ...classOptions(fed, 'male')])].map((v) => ({ v, label: v }))} value={f.weight_class} onChange={(v) => tog('weight_class', v)} />
        <T k="strong">Age</T><Chips options={[{ v: 'junior', label: '23 and under' }, { v: 'open', label: '24–39' }, { v: 'master', label: '40+' }]} value={f.age} onChange={(v) => tog('age', v)} />
        <T k="strong">Equipment</T><Chips options={[{ v: 'raw', label: 'Raw' }, { v: 'wraps', label: 'Wraps' }, { v: 'single', label: 'Single-ply' }, { v: 'multi', label: 'Multi-ply' }]} value={f.equipment} onChange={(v) => tog('equipment', v)} />
        <T k="strong">Experience</T><Chips options={Object.entries(EXPERIENCE).map(([v, label]) => ({ v, label }))} value={f.experience} onChange={(v) => tog('experience', v)} />
        <T k="strong">Federation</T><Chips options={FEDERATIONS.map((x) => ({ v: x.id, label: x.name }))} value={f.federation} onChange={(v) => tog('federation', v)} />
        <Field label="Country (two letters)" value={f.country ?? ''} onChange={(s) => setF({ ...f, country: s.toUpperCase().slice(0, 2) || undefined })} max={2} />
      </Sheet>
    </>
  );
}
function Feed() {
  const { data, err, load } = useRemote<Post[]>('feed');
  if (err) return <Fail err={err} load={load} />;
  if (!data) return <Loading />;
  if (!data.length) return <Empty icon="share" title="Quiet so far" text="Posts from friends and people you follow appear here. Share one from a session, achievement or record." />;
  return <>{data.map((p) => <Panel key={p.id} style={{ gap: 4 }}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T k="strong" style={{ flex: 1 }}>{p.name} <T k="label">@{p.handle}, {ago(new Date(p.at))}</T></T><Tag color={c.orange}>{{ pr: 'Record', workout: 'Workout', achievement: 'Achievement', meet: 'Competition' }[p.kind] ?? p.kind}</Tag></View>{p.body.title ? <T k="h3">{p.body.title}</T> : null}{p.body.text ? <T k="small">{p.body.text}</T> : null}{Array.isArray(p.body.top) ? p.body.top.map((x) => <T key={String(x)} k="small" color={c.silver}>{String(x)}</T>) : null}{p.me ? <Btn small kind="ghost" title="Delete" onPress={() => act(rpc('post_delete', { pid: p.id }), load)} style={{ alignSelf: 'flex-start', marginTop: 6 }} /> : null}</Panel>)}</>;
}

function PersonRow({ p, load, last }: { p: Card; load: () => void; last?: boolean }) {
  const [open, setOpen] = useState(false);
  const u = useUnit();
  const doit = (action: string, msg?: string) => act(rpc('social_act', { target: p.id, action }), () => { setOpen(false); load(); }, msg);
  return (
    <>
      <Row title={p.name} sub={`@${p.handle}${p.weight_class ? `, ${p.weight_class} kg` : ''}${p.visible ? '' : ', private'}`} icon="profile" right={p.relation === 'received' ? <View style={{ flexDirection: 'row', gap: 6 }}><Btn small title="Accept" onPress={() => doit('accept')} /><Btn small kind="ghost" title="No" onPress={() => doit('decline')} /></View> : p.relation === 'friend' ? <Tag color={c.good}>Friend</Tag> : p.relation === 'sent' ? <Tag>Sent</Tag> : undefined} onPress={() => setOpen(true)} last={last} />
      <Sheet open={open} onClose={() => setOpen(false)} title={p.name}>
        <T k="small">@{p.handle}{p.country ? `, ${p.country}` : ''}{p.experience ? `, ${EXPERIENCE[p.experience]}` : ''}</T>
        {p.level_xp !== undefined && p.level_xp !== null ? <T k="h3" color={rankFor(p.level_xp).rank.color}>{rankFor(p.level_xp).rank.name}</T> : null}
        {p.records ? <View style={{ flexDirection: 'row', gap: 18 }}>{LIFTS.map((l) => <View key={l}><T k="label">{LIFT_SHORT[l]}</T><T k="num" size={24} color={LIFT_TEXT[l]}>{p.records?.[l] ? fmt(Number(p.records[l]), u) : '–'}</T></View>)}</View> : <T k="small">{p.visible ? 'Records are not shared.' : 'This profile is private.'}</T>}
        {p.bodyweight ? <T k="small">Bodyweight {fmt(Number(p.bodyweight), u)}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {p.relation === 'none' ? <Btn small title="Add friend" onPress={() => doit('request', 'Request sent')} /> : p.relation === 'received' ? <Btn small title="Accept" onPress={() => doit('accept')} /> : <Btn small kind="ghost" title={p.relation === 'sent' ? 'Cancel request' : 'Remove friend'} onPress={() => doit('remove')} />}
          <Btn small kind="ghost" title={p.following ? 'Unfollow' : 'Follow'} onPress={() => doit(p.following ? 'unfollow' : 'follow')} />
          <Btn small kind="danger" title="Block" onPress={() => void confirm(`Block ${p.name}?`, 'You will not see each other anywhere.', 'Block', true).then((y): unknown => y && doit('block', 'Blocked'))} />
          <Btn small kind="danger" title="Report" onPress={() => void confirm(`Report ${p.name}?`, 'For abuse, impersonation or fake lifts. We will review it.', 'Report').then((y): unknown => y && act(rpc('social_report', { target: p.id, why: 'Reported in app' }), () => setOpen(false), 'Reported'))} />
        </View>
      </Sheet>
    </>
  );
}
function Friends() {
  const { data, err, load } = useRemote<{ friends: Card[]; received: Card[]; sent: Card[]; following: Card[] }>('social_network');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Card[] | null>(null);
  const search = () => { if (q.trim().length >= 2) rpc<Card[]>('social_search', { q: q.trim().replace(/^@/, '') }).then(setFound, (e: Error) => toast(e.message, 'bad')); else toast('Type at least two letters', 'info'); };
  const all = () => { load(); if (found) search(); };
  if (err) return <Fail err={err} load={load} />;
  const block = (t: string, l?: Card[]) => (l?.length ? <View key={t}><Head>{t}</Head><List>{l.filter(Boolean).map((p, i) => <PersonRow key={p.id} p={p} load={all} last={i === l.length - 1} />)}</List></View> : null);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><Field style={{ flex: 1 }} label="Find someone" value={q} onChange={setQ} placeholder="Handle or name" /><Btn title="Search" small onPress={search} style={{ minHeight: 52 }} /></View>
      {found ? (found.length ? block('Results', found) : <T k="small">Nobody found. Friends-only profiles need the exact handle.</T>) : null}
      {!data ? <Loading /> : <>{block('Requests', data.received)}{block('Friends', data.friends)}{block('Sent', data.sent)}{block('Following', data.following)}{!data.friends.length && !data.received.length && !data.sent.length && !data.following.length ? <Empty icon="users" title="No friends yet" text="Search by handle. Both people have to agree." /> : null}</>}
    </>
  );
}
function Groups() {
  const { data, err, load } = useRemote<Group[]>('my_groups');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'group' | 'gym'>('group');
  const [code, setCode] = useState('');
  const [sel, setSel] = useState<Group | null>(null);
  if (err) return <Fail err={err} load={load} />;
  return (
    <>
      {!data ? <Loading /> : data.length ? <List>{data.map((g, i) => <Row key={g.id} icon="users" title={g.name} sub={`${g.kind === 'gym' ? 'Gym' : 'Private group'}, ${g.members} member${Number(g.members) === 1 ? '' : 's'}, code ${g.code}`} onPress={() => setSel(g)} last={i === data.length - 1} />)}</List> : <Empty icon="users" title="No groups yet" text="Create one for your gym or training partners, or join with a code." />}
      <Panel style={{ gap: 10 }}><T k="h3">Join with a code</T><View style={{ flexDirection: 'row', gap: 10 }}><Field style={{ flex: 1 }} value={code} onChange={setCode} placeholder="8 characters" max={8} /><Btn small title="Join" disabled={code.trim().length < 8} onPress={() => act(rpc('group_join', { c: code }), () => { setCode(''); load(); }, 'Joined')} /></View></Panel>
      <Panel style={{ gap: 10 }}><T k="h3">Create</T><Field value={name} onChange={setName} placeholder="Name" max={40} /><Chips options={[{ v: 'group', label: 'Private group' }, { v: 'gym', label: 'Gym' }]} value={kind} onChange={setKind} /><Btn small title="Create" disabled={name.trim().length < 2} onPress={() => act(rpc('group_create', { n: name.trim(), k: kind }), () => { setName(''); load(); }, 'Created')} /></Panel>
      {sel ? <GroupSheet g={sel} onClose={() => setSel(null)} load={load} /> : null}
    </>
  );
}
function GroupSheet({ g, onClose, load }: { g: Group; onClose: () => void; load: () => void }) {
  const [cat, setCat] = useState<string>('dots');
  const b = BOARDS.find((x) => x.v === cat)!;
  const r = useRemote<BoardRow[]>('leaderboard', { category: cat, f: { group: g.id } });
  return (
    <Sheet open onClose={onClose} title={g.name} footer={<Btn title={g.mine ? 'Delete group' : 'Leave group'} kind="danger" onPress={() => void confirm(g.mine ? 'Delete this group for everyone?' : 'Leave this group?', undefined, g.mine ? 'Delete' : 'Leave', true).then((y): unknown => y && act(rpc('group_leave', { g: g.id }), () => { onClose(); load(); }))} />}>
      <Note>Invite with the code {g.code}. Members who turned on leaderboards are ranked here.</Note>
      <Chips wrap={false} options={BOARDS.map((x) => ({ v: x.v as string, label: x.label }))} value={cat} onChange={setCat} />
      {r.err ? <T k="small">{r.err}</T> : !r.data ? <Loading /> : <Rows rows={r.data} f={b.f} />}
    </Sheet>
  );
}
function Challenges() {
  const { data, err, load } = useRemote<Challenge[]>('challenge_list');
  const net = useRemote<{ friends: Card[] }>('social_network');
  const [open, setOpen] = useState(false);
  const today = ymd(nowMs());
  const [x, setX] = useState({ t: '', m: 'sessions', k: 'monthly', s: today, e: addDays(today, 30), aud: 'friends', rival: '' });
  if (err) return <Fail err={err} load={load} />;
  const unit = { sessions: 'sessions', volume: 'kg', improvement: '%' } as const;
  return (
    <>
      <Btn title="New challenge" icon="plus" small onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start' }} />
      {!data ? <Loading /> : data.length ? data.map((ch) => {
        const b = [...ch.board].sort((p, q) => Number(q.value ?? -999) - Number(p.value ?? -999));
        return (
          <Panel key={ch.id} accent={ch.kind === 'battle' ? c.bad : c.orange} style={{ gap: 6 }}>
            <T k="label">{ch.kind === 'battle' ? 'Strength battle' : 'Challenge'}, {ch.starts} to {ch.ends}</T>
            <T k="h3">{ch.title}</T>
            {b.map((r, i) => <View key={i} style={{ flexDirection: 'row' }}><T k="strong" color={r.me ? c.orange : undefined} style={{ flex: 1 }}>{i + 1}. {r.name}</T><T k="num" size={18}>{r.value === null ? '–' : `${Math.round(Number(r.value) * 10) / 10} ${unit[ch.metric]}`}</T></View>)}
            <Btn small kind={ch.joined ? 'ghost' : 'main'} title={ch.joined ? (ch.mine ? 'End challenge' : 'Leave') : 'Join'} onPress={() => act(rpc('challenge_join', { c: ch.id, joining: !ch.joined }), load)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
          </Panel>
        );
      }) : <Empty icon="flag" title="No challenges" text="Start one on sessions, volume or improvement. Progress comes from synced training." />}
      <Sheet open={open} onClose={() => setOpen(false)} title="New challenge" footer={<Btn title="Start" onPress={() => { if (x.t.trim().length < 3) return toast('Give it a name', 'bad'); if (!validYmd(x.s) || !validYmd(x.e) || x.e < x.s) return toast('Check the dates', 'bad'); if (x.k === 'battle' && !x.rival) return toast('Choose a friend', 'bad'); act(rpc('challenge_create', { t: x.t.trim(), m: x.m, k: x.k, s: x.s, e: x.e, aud: x.aud, rival: x.k === 'battle' ? x.rival : null }), () => { setOpen(false); load(); }, 'Started'); }} />}>
        <Field label="Name" value={x.t} onChange={(t) => setX({ ...x, t })} max={60} />
        <Chips options={[{ v: 'monthly', label: 'Open challenge' }, { v: 'battle', label: 'Strength battle' }]} value={x.k} onChange={(k) => setX({ ...x, k })} />
        {x.k === 'battle' ? (net.data?.friends.length ? <Chips options={net.data.friends.map((p) => ({ v: p.id, label: p.name }))} value={x.rival} onChange={(rival) => setX({ ...x, rival })} /> : <T k="small">Battles are between friends. Add one first.</T>) : <Chips options={[{ v: 'friends', label: 'Friends can join' }, { v: 'public', label: 'Anyone can join' }]} value={x.aud} onChange={(aud) => setX({ ...x, aud })} />}
        <T k="strong">Measured by</T>
        <Chips options={[{ v: 'sessions', label: 'Days trained' }, { v: 'volume', label: 'Volume' }, { v: 'improvement', label: 'Improvement %' }]} value={x.m} onChange={(m) => setX({ ...x, m })} />
        <View style={{ flexDirection: 'row', gap: 10 }}><Field style={{ flex: 1 }} label="Start" value={x.s} onChange={(s) => setX({ ...x, s })} /><Field style={{ flex: 1 }} label="End" value={x.e} onChange={(e) => setX({ ...x, e })} /></View>
        <Note>Improvement is the fairest between lifters of different strength. Train to your plan, not to the board.</Note>
      </Sheet>
    </>
  );
}
