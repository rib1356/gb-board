import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Camera, Plus, ChevronLeft, Check, Trash2, CircleDot, Loader2, Star, Pencil, CheckCircle2, Menu, RefreshCw, StarHalf, Trophy, Zap, Search, X } from 'lucide-react';
import { BOARD_OWNER, INJURY_LOG } from './lib/boardConfig';
import { boardTitle, nameToSave } from './lib/boardName';
import { HOLD_COLORS, USUAL_HOLDS, loadHoldStyle, saveHoldStyle } from './lib/holdStyle';
import { applyColours, loadColours, resetColours, saveColours } from './lib/colours';
import { getOrCreateBoard, listProblems, uploadBoardPhoto, uploadProblemMask, createProblem, deleteProblem, updateProblem, setProblemGrade, restoreProblem, listTicks, listBoardTicks, listBoardVotes, listBoardProjectSessions, addProjectSession, removeProjectSession, saveVote, createTick, deleteTick, listClimbers, createClimber, listWarmupSessions, listBoardWarmups, saveWarmup, saveVolumes, saveBoardName, createWarmupSession, deleteWarmupSession, uploadMaskFile, moveProblem, saveAlignments, listHolds, addHold, deleteHold, listPhotoProblems } from './lib/board';
import { outlinesForSavedHolds, splitOutline } from './lib/holdMap';
import { maskToOutline } from './lib/outline';
import { mapHolds } from './lib/mapHolds';
import { getStoredClimberId, setStoredClimberId } from './lib/climberStorage';
import { getProjectsCollapsed, setProjectsCollapsed } from './lib/projectsStorage';
import { resizeFileToBlob } from './lib/image';
import { pointFromClientCoords, validateDraft, holdAtPoint, cleanHold } from './lib/holds';
import { photoStatus } from './lib/photoStatus';
import { GRADES } from './lib/grades';
import { SORTS, sortAndFilterProblems, applySend, gradeNumber, gradeOf, gradeLabel } from './lib/problemList';
import { sentProblemIds, firstSendIds } from './lib/sends';
import { countedVotes, starSummary, gradeVoteCounts, gradeChoices, gradeVoteLabel, voteFor, replaceVote, withShownGrades, provisionalGrade } from './lib/votes';
import VotePicker from './votes/VotePicker';
import { inputStyle, sectionHeading, formatShortDate, projectBlue } from './ui';
import { firstAscents, popularFrom } from './lib/boardStats';
import HoldHighlight from './HoldHighlight';
import { ChalkRing, FaceShape, PinnedFace, VolumeMarks } from './HoldOverlays';
import { isPinned, faceListLines, setFace, facesOnPhoto, faceHold, upgradeVolumes } from './lib/volumes';
import { usePullToRefresh, PULL_THRESHOLD } from './usePullToRefresh';
import { useSystemBack } from './useSystemBack';
import { useEdgeSwipeBack } from './useEdgeSwipeBack';
import WarmupScreen from './warmup/WarmupScreen';
import WarmupEditor from './warmup/WarmupEditor';
import WarmupRun from './warmup/WarmupRun';
import VolumesScreen from './volumes/VolumesScreen';
import LogbookScreen from './logbook/LogbookScreen';
import BoardStatsScreen from './stats/BoardStatsScreen';
import FaceButtons from './volumes/FaceButtons';
import TweaksHub from './tweaks/TweaksHub';
import LineUpScreen from './move/LineUpScreen';
import CheckScreen from './move/CheckScreen';
import OldProblem from './move/OldProblem';
import { solveHomography } from './lib/homography';
import {
  checkList, isMovedBy, moveHold, movedFields, moveSides, nextToCheck, olderPhotos, onCurrentSide, putBackFields,
  recheckedFields, sidesOnPhoto, upsertAlignment,
} from './lib/movePhoto';
import { loadCheckAgain, saveCheckAgain } from './lib/checkAgain';
import { warpMaskBlob } from './lib/warpImage';
import UnlockSheet from './tweaks/UnlockSheet';
import InjuryPage from './tweaks/InjuryPage';
import InjuryForm from './tweaks/InjuryForm';
import CheckinSheet from './tweaks/CheckinSheet';
import { useTweaks } from './tweaks/useTweaks';
import MainMenu from './menu/MainMenu';
import ClimberSheet from './menu/ClimberSheet';
import SettingsScreen from './settings/SettingsScreen';
import FitTitle from './FitTitle';
import { useLongPress } from './tweaks/useLongPress';
import { todayISO } from './lib/warmup';
import { localDate } from './lib/dates';
import { boardDays, injuryTitle, shortDate } from './lib/injuries';
import { workedOn, yourProjects, sessionsToSend, sessionsLabel, sendTagLabel } from './lib/projects';
import WorkedButton from './projects/WorkedButton';
import YourProjects from './projects/YourProjects';
import { checkinsFor } from './lib/checkins';

// Dynamically imported so the segmentation library (and its model weights)
// only load once someone actually opens "New problem" -- most visits are
// just browsing existing problems, and this is the biggest chunk in the
// bundle by far.
const loadSegmentModule = () => import('./lib/segment');

// A photo's height / width, from the browser's copy of it.
const loadPhotoAspect = (url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => (img.naturalWidth > 0 ? resolve(img.naturalHeight / img.naturalWidth) : reject(new Error('Photo has no size')));
  img.onerror = () => reject(new Error('Could not load the photo'));
  img.src = url;
});

// Stats gets this while the holds haven't loaded (or can't), so its heatmap
// isn't worked out again on every render.
const NO_OUTLINES = [];

// Tap hit radius (as a fraction of the photo's displayed size) for
// a hold that's still showing as a circle marker rather than a real mask.
const HOLD_HIT_RADIUS_PX = 22;

const fontImport = `
  @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap');
`;

// The problem page's grade badge: orange, or grey and dashed when it only
// comes from votes. The same look whether or not it's a button.
const detailGradeStyle = (problem) => ({
  fontFamily: "'JetBrains Mono', monospace", background: 'var(--card)',
  border: `1px ${problem.gradeProvisional ? 'dashed' : 'solid'} var(--line)`,
  color: problem.gradeProvisional ? '#8b8d91' : 'var(--accent)',
  fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 6,
});

function StarRating({ rating }) {
  if (rating == null) return null;
  return (
    <div aria-label={`Rating: ${rating} out of 5`} style={{ display: 'flex', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        n - 0.5 === rating ? (
          <span key={n} style={{ position: 'relative', display: 'inline-flex' }}>
            <Star size={14} fill="none" color="var(--line)" />
            <StarHalf size={14} fill="var(--accent)" color="var(--accent)" style={{ position: 'absolute', left: 0, top: 0 }} />
          </span>
        ) : (
          <Star key={n} size={14} fill={n <= rating ? 'var(--accent)' : 'none'} color={n <= rating ? 'var(--accent)' : 'var(--line)'} />
        )
      ))}
    </div>
  );
}

function formatSendDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

// When the next screen is shorter than where you were, iOS trims the old
// scroll spot to fit a moment after the switch, and that beats a scroll to the
// top made during it. Holding the page's height for a couple of frames lets
// the top land first, then the page shrinks with nothing to trim.
function holdPageHeight() {
  document.body.style.minHeight = `${document.documentElement.scrollHeight}px`;
  requestAnimationFrame(() => requestAnimationFrame(() => { document.body.style.minHeight = ''; }));
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ fontSize: 12, color: '#8b8d91', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</label>
      {children}
    </div>
  );
}

export default function App() {
  const [board, setBoard] = useState(null);
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const tweaks = useTweaks();
  const [colours, setColours] = useState(loadColours);
  const [holdLook, setHoldLook] = useState(loadHoldStyle);
  // For the highlight set-up, which shouldn't start again when the look changes.
  const holdLookRef = useRef(holdLook);
  useEffect(() => { holdLookRef.current = holdLook; }, [holdLook]);
  const changeHoldLook = (next) => { saveHoldStyle(next); setHoldLook(next); };
  useLayoutEffect(() => applyColours(colours), [colours]);
  const title = boardTitle(board);
  // Also the name a phone suggests when you add the app to its home screen.
  useEffect(() => { document.title = title; }, [title]);
  const [unlocking, setUnlocking] = useState(false);
  // The injury the injury page (and its edit form) shows.
  const [injuryId, setInjuryId] = useState(null);
  // The open check-in sheet: { injuryId, editing: the check-in tapped, or null }.
  const [checkinSheet, setCheckinSheet] = useState(null);
  const [view, setView] = useState('list'); // list | new | edit-details | detail | settings | tweaks (the injury log) | injury | injury-new | injury-edit | volumes | ...
  // Where Back on a problem goes -- the list, or the logbook it was opened from.
  const [backTo, setBackTo] = useState('list');
  // Logbook days stay open, and the tab stays picked, while you look at one
  // of their problems and come back.
  const [openLogbookDays, setOpenLogbookDays] = useState(() => new Set());
  // Here rather than in Your projects, so it survives a trip to a problem and
  // Back (keeping the list's scroll spot right), and resets only on load.
  const [coldOpen, setColdOpen] = useState(false);
  // Folding Your projects away is remembered on this phone.
  const [projectsCollapsed, setProjectsCollapsedState] = useState(getProjectsCollapsed);
  const toggleProjectsCollapsed = () => {
    const next = !projectsCollapsed;
    setProjectsCollapsedState(next);
    setProjectsCollapsed(next);
  };
  const [logbookTab, setLogbookTab] = useState('sessions');
  const [selectedId, setSelectedId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const [draftHolds, setDraftHolds] = useState([]);
  const [placeType, setPlaceType] = useState('start');
  // Draft holds carry a draft-only _key, so an in-flight mask decode lands on
  // the right hold even after others are added or removed.
  const nextKeyRef = useRef(0);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [setter, setSetter] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deletedProblem, setDeletedProblem] = useState(null);
  const [sort, setSort] = useState('newest');
  const [unsentOnly, setUnsentOnly] = useState(false);
  // Stays while you open a problem and come back; gone on reload.
  const [search, setSearch] = useState('');
  const [warmupFocusId, setWarmupFocusId] = useState(null);
  const [warmupSessions, setWarmupSessions] = useState([]);
  const [savingWarmup, setSavingWarmup] = useState(false);
  // While marking a volume face in setup, photo taps add its corners (or its pin).
  const [marking, setMarking] = useState(null);
  const [savingVolumes, setSavingVolumes] = useState(false);
  // Moving problems onto a new board photo (board setup): the old photo being moved
  // from, where the check is up to, the problem being saved, and its error.
  const [moveFrom, setMoveFrom] = useState(null);
  const [moveIndex, setMoveIndex] = useState(0);
  // Checking every problem again (say after re-marking volumes): the ids
  // looked at so far, or null when not doing that.
  const [checkAgain, setCheckAgain] = useState(null);
  // While fixing a problem's holds: whether the old problem is showing over
  // the new photo, and the photo's size to draw it at.
  const [peekOld, setPeekOld] = useState(false);
  const [peekSize, setPeekSize] = useState({ width: 0, height: 0 });
  const [moveBusyId, setMoveBusyId] = useState(null);
  const [moveError, setMoveError] = useState('');
  const [savingLineUp, setSavingLineUp] = useState(false);
  // Fix holds from the check: the hold editor works on the new photo, and
  // Save / Back go back to the check. { problemId, photoUrl }
  const [fixing, setFixing] = useState(null);

  const [ticks, setTicks] = useState([]);
  const [savingVote, setSavingVote] = useState(false);
  const [savingGrade, setSavingGrade] = useState(false);
  // Every send on the board, so the list knows who has sent what.
  const [boardTicks, setBoardTicks] = useState([]);
  // Every climber's project sessions; each view filters to whoever is picked.
  const [projectSessions, setProjectSessions] = useState([]);
  const [boardWarmups, setBoardWarmups] = useState(null); // for Board stats; null until loaded
  // Problems with a Worked save in flight. A ref, not state, so a fast double
  // tap can't slip in before a re-render; per problem, so a stalled save on one
  // doesn't swallow taps on another.
  const savingWorkedRef = useRef(new Set());
  const [boardVotes, setBoardVotes] = useState([]);
  const [showLogForm, setShowLogForm] = useState(false);
  const [tickDate, setTickDate] = useState('');
  const [tickNotes, setTickNotes] = useState('');
  const [tickIsFlash, setTickIsFlash] = useState(false);
  const [tickVote, setTickVote] = useState({ grade: null, feel: null, stars: null });
  const [loggingTick, setLoggingTick] = useState(false);

  const [climbers, setClimbers] = useState([]);
  const [currentClimberId, setCurrentClimberId] = useState(null);
  const [pickingClimber, setPickingClimber] = useState(false);
  const [climberError, setClimberError] = useState('');
  // Where the open burger menu hangs from (its button's bottom edge), or null.
  const [menuTop, setMenuTop] = useState(null);
  const [newClimberName, setNewClimberName] = useState('');
  const [addingClimber, setAddingClimber] = useState(false);

  const imgWrapRef = useRef(null);
  // Each photo's shape once it has loaded, by url, so its space is kept while
  // it's drawn again and the page doesn't grow under you on the way back.
  const [photoShapes, setPhotoShapes] = useState({});
  // The whole page, which the iOS edge swipe slides with your finger.
  const pageRef = useRef(null);
  // Where the list, logbook or stats were scrolled to when you headed off
  // somewhere, keyed by view, so going back lands you on the same spot instead
  // of wherever the screen you're leaving left off.
  const scrollSpotsRef = useRef({});
  const [segmentModule, setSegmentModule] = useState(null);
  // Whether THIS session's embedding (not just the session-wide model) is
  // ready -- the model only needs loading once per page session, but each
  // new/edit session needs its own embedding computed against its own photo.
  const [embeddingReady, setEmbeddingReady] = useState(false);
  const [segmentUnavailable, setSegmentUnavailable] = useState(false);
  const segmenterRef = useRef(null);
  const embeddingRef = useRef(null);
  // The real holds outlined on the board's current photo, and the point picked
  // on the Stats heatmap (kept here so it survives a trip to a problem).
  // null until this photo's holds have loaded, so nothing writes from a guess.
  const [holdOutlines, setHoldOutlines] = useState(null);
  const holdsPhotoRef = useRef(null);
  const mappingRef = useRef(false);
  const [statsPick, setStatsPick] = useState(null);
  // Bumped each time Stats unmounts, so a mapping run can tell it was left.
  const statsVisitRef = useRef(0);
  const withKey = (hold) => ({ ...hold, _key: nextKeyRef.current++ });

  // Editing must target the problem's own saved photo, not the board's
  // current one -- the board photo may have been replaced since this
  // problem was set, and the holds' x/y fractions only line up with the
  // photo they were originally placed on.
  const editingProblem = editingId ? problems.find((p) => p.id === editingId) : null;
  const activePhotoUrl = fixing?.photoUrl || editingProblem?.photo_url || board?.photo_url;
  const volumes = upgradeVolumes(board?.volumes);

  useEffect(() => {
    if (!board?.id || !board.photo_url) return undefined;
    let cancelled = false;
    holdsPhotoRef.current = board.photo_url;
    listHolds(board.id, board.photo_url)
      .then((rows) => { if (!cancelled) setHoldOutlines(rows); })
      .catch((err) => console.error('Could not load the hold outlines:', err));
    // Leaving a photo drops its outlines and any hold picked on it.
    return () => { cancelled = true; holdsPhotoRef.current = null; setHoldOutlines(null); setStatsPick(null); };
  }, [board?.id, board?.photo_url]);

  useEffect(() => {
    if (view !== 'stats' || !board?.id) return undefined;
    let cancelled = false;
    listBoardWarmups(board.id, popularFrom(localDate()))
      .then((rows) => { if (!cancelled) setBoardWarmups(rows); })
      .catch((err) => {
        console.error('Could not load the warm-ups:', err);
        // Popular lately still shows, with warm-ups counted.
        if (!cancelled) setBoardWarmups((prev) => prev ?? []);
      });
    return () => { cancelled = true; };
  }, [view, board?.id]);

  useEffect(() => {
    if (view !== 'stats') return undefined;
    return () => { statsVisitRef.current += 1; };
  }, [view]);

  useEffect(() => {
    if (view !== 'new' || !activePhotoUrl) return;
    let cancelled = false;
    let mod;
    segmenterRef.current = null;
    embeddingRef.current = null;
    loadSegmentModule()
      .then((loaded) => {
        if (cancelled) return undefined;
        mod = loaded;
        return mod.loadSegmenter();
      })
      .then((seg) => {
        if (cancelled || !seg) return undefined;
        segmenterRef.current = seg;
        return mod.computeEmbedding(seg, activePhotoUrl);
      })
      .then((emb) => {
        if (cancelled || !emb) return;
        embeddingRef.current = emb;
        setSegmentModule(mod);
        setEmbeddingReady(true);
        // Editing seeds draftHolds from the saved problem, without masks --
        // decode each one now so they become tappable/highlighted just like a
        // freshly-placed hold. Matched by _key (not index) so an in-flight
        // decode can't land on the wrong hold if the user removes another one
        // before it resolves. Faces are never segmented.
        const seg = segmenterRef.current;
        setDraftHolds((prev) => {
          prev.forEach((h) => {
            if (h._mask || h.face) return;
            mod.maskAtPoint(seg, emb, h.x, h.y)
              .then((mask) => {
                if (cancelled) return;
                const maskUrl = mod.maskToDataUrl(mask, holdLookRef.current.colours[h.type], holdLookRef.current.strength / 100);
                setDraftHolds((cur) => cur.map((hh) => (hh._key === h._key ? { ...hh, _mask: mask, _maskUrl: maskUrl } : hh)));
              })
              .catch((err) => console.error('Highlight decode failed for this hold:', err));
          });
          return prev;
        });
      })
      .catch((err) => {
        // No highlight support this session -- taps fall back to circle markers.
        // (loadSegmenter's result is cached, so this stays true for the rest
        // of the page session rather than needing to be reset on retry.)
        if (cancelled) return;
        setSegmentUnavailable(true);
        console.error('Highlight setup failed:', err);
      });
    return () => {
      cancelled = true;
      // Runs before the next session's body (even a same-photo re-edit,
      // since `view` itself changed to get back here) -- so this is what
      // makes the loading banner reappear for a later session instead of
      // staying stuck "ready" from a previous one.
      setEmbeddingReady(false);
    };
  }, [view, activePhotoUrl]);

  useEffect(() => {
    (async () => {
      try {
        const b = await getOrCreateBoard();
        setBoard(b);
        const [p, bt, bv, ps] = await Promise.all([listProblems(b.id), listBoardTicks(b.id), listBoardVotes(b.id), listBoardProjectSessions(b.id)]);
        setProblems(p);
        setBoardTicks(bt);
        setBoardVotes(bv);
        setProjectSessions(ps);
        const c = await listClimbers();
        setClimbers(c);
        const storedId = getStoredClimberId();
        if (storedId && c.some((climber) => climber.id === storedId)) {
          setCurrentClimberId(storedId);
        }
      } catch (e) {
        console.error(e);
        setError('Could not load the board — check your connection and try again.');
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!deletedProblem) return;
    const timer = setTimeout(() => setDeletedProblem(null), 6000);
    return () => clearTimeout(timer);
  }, [deletedProblem]);

  useEffect(() => {
    if (view !== 'detail' || !selectedId) return undefined;
    // On slow signal you can leave and open another problem before this one's
    // sends arrive, so an answer for a problem you've left is dropped.
    let cancelled = false;
    (async () => {
      try {
        const t = await listTicks(selectedId);
        if (!cancelled) setTicks(t);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError('Could not load the send log — check your connection and try again.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [view, selectedId]);

  useLayoutEffect(() => {
    // Every screen shares the one page scroll, so each starts at the top unless
    // you're coming back to a spot. Every trip starts from the list, so landing
    // on it uses up the lot -- one left behind by leaving a problem some other
    // way (saving an edit, say) can't jump the page later.
    const spots = scrollSpotsRef.current;
    const y = spots[view] ?? 0;
    if (view === 'list') scrollSpotsRef.current = {};
    else delete spots[view];
    window.scrollTo(0, y);
  }, [view]);

  // Last sessions are your own. `currentClimber` is declared further down, so
  // reading it in this effect's dependencies would throw -- work the name out here.
  const warmupClimberName = climbers.find((c) => c.id === currentClimberId)?.name ?? null;
  useEffect(() => {
    // Nobody picked: nothing to load, and the screen hides Last sessions.
    if (view !== 'warmup' || !board || !warmupClimberName) return undefined;
    // A slow load for someone you've since switched away from mustn't land.
    let cancelled = false;
    (async () => {
      try {
        const sessions = await listWarmupSessions(board.id, warmupClimberName);
        if (!cancelled) setWarmupSessions(sessions);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError('Could not load past warm-ups — check your connection and try again.');
      }
    })();
    return () => { cancelled = true; };
  }, [view, board, warmupClimberName]);

  // The hub reloads the injuries each time it's opened, once signed in.
  // (refresh never changes, so this runs on the view and the status alone.)
  const refreshTweaks = tweaks.refresh;
  useEffect(() => {
    if (view === 'tweaks' && tweaks.status === 'signed-in') refreshTweaks();
  }, [view, tweaks.status, refreshTweaks]);

  const counted = useMemo(() => countedVotes(boardVotes, boardTicks), [boardVotes, boardTicks]);
  // Problems with the grade they show: an ungraded one takes its votes'
  // provisional grade. Raw `problems` stays the source for edits and saves.
  const shownProblems = useMemo(() => withShownGrades(problems, counted), [problems, counted]);
  const ownerBoardDays = useMemo(() => boardDays(boardTicks, BOARD_OWNER, projectSessions), [boardTicks, projectSessions]);

  // Added to the home screen, the app sits suspended in memory between visits,
  // so the list never sees problems someone else has set unless it re-reads.
  const refreshList = async ({ quiet = false } = {}) => {
    try {
      const b = await getOrCreateBoard();
      // Alongside, not in the way: the list never waits on the hold map, and a
      // failed read keeps the outlines the screen already has.
      listHolds(b.id, b.photo_url)
        .then((rows) => { if (holdsPhotoRef.current === b.photo_url) setHoldOutlines(rows); })
        .catch((err) => console.error('Could not reload the hold outlines:', err));
      const [p, bt, bv, ps, c] = await Promise.all([listProblems(b.id), listBoardTicks(b.id), listBoardVotes(b.id), listBoardProjectSessions(b.id), listClimbers()]);
      setBoard(b);
      setProblems(p);
      setBoardTicks(bt);
      setBoardVotes(bv);
      setProjectSessions(ps);
      setClimbers(c);
    } catch (err) {
      console.error(err);
      if (!quiet) setError('Could not refresh the board — check your connection and try again.');
    }
  };

  useEffect(() => {
    if (view !== 'list') return undefined;
    const onVisibilityChange = () => {
      // Quiet, since the network is often still waking up with the phone.
      if (document.visibilityState === 'visible') refreshList({ quiet: true });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [view]);

  const { pull, refreshing } = usePullToRefresh(view === 'list' && !loading && menuTop === null && !pickingClimber, refreshList);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !board) return;
    setUploading(true);
    setError('');
    try {
      const blob = await resizeFileToBlob(file);
      const updated = await uploadBoardPhoto(board.id, blob);
      setBoard(updated);
      setUploading(false);
      return true;
    } catch (err) {
      console.error(err);
      setError('Could not upload that photo — try a different one.');
      setUploading(false);
      return false;
    }
  };

  const handleSelectClimber = (id) => {
    setCurrentClimberId(id);
    setStoredClimberId(id);
    setPickingClimber(false);
  };

  const pickClimber = () => {
    setClimberError('');
    setPickingClimber(true);
  };

  const handleAddClimber = async () => {
    if (!newClimberName.trim()) return;
    setAddingClimber(true);
    setClimberError('');
    try {
      const created = await createClimber(newClimberName);
      setClimbers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCurrentClimberId(created.id);
      setStoredClimberId(created.id);
      setNewClimberName('');
      setPickingClimber(false);
    } catch (err) {
      console.error(err);
      setClimberError('Could not add that climber — check your connection and try again.');
    }
    setAddingClimber(false);
  };

  const handleImageClick = (e) => {
    if (view === 'volumes') {
      if (!marking || savingVolumes) return;
      const rect = imgWrapRef.current.getBoundingClientRect();
      const point = pointFromClientCoords(rect, e.clientX, e.clientY);
      if (marking.mode === 'pin') finishMarking([point]);
      else setMarking((m) => ({ ...m, points: [...m.points, point] }));
      return;
    }
    if (view !== 'new') return;
    // Wait for highlight mode to finish loading (or fail) before placing a
    // hold -- otherwise an early tap gets stuck as a plain circle forever,
    // since a hold's mask is only ever attempted at tap time.
    if (!embeddingReady && !segmentUnavailable) return;
    const rect = imgWrapRef.current.getBoundingClientRect();
    const point = pointFromClientCoords(rect, e.clientX, e.clientY);

    const radiusXFrac = HOLD_HIT_RADIUS_PX / rect.width;
    const radiusYFrac = HOLD_HIT_RADIUS_PX / rect.height;
    const hitIndex = holdAtPoint(draftHolds, point.x, point.y, radiusXFrac, radiusYFrac);
    if (hitIndex !== -1) {
      const hitKey = draftHolds[hitIndex]._key;
      setDraftHolds((prev) => prev.filter((h) => h._key !== hitKey));
      return;
    }

    const newHold = withKey({ ...point, type: placeType });
    setDraftHolds((prev) => [...prev, newHold]);

    const segmenter = segmenterRef.current;
    const embedding = embeddingRef.current;
    if (segmenter && embedding && segmentModule) {
      segmentModule.maskAtPoint(segmenter, embedding, point.x, point.y)
        .then((mask) => {
          const maskUrl = segmentModule.maskToDataUrl(mask, holdLook.colours[newHold.type], holdLook.strength / 100);
          setDraftHolds((prev) => prev.map((h) => (h._key === newHold._key ? { ...h, _mask: mask, _maskUrl: maskUrl } : h)));
        })
        .catch((err) => {
          // This hold just keeps its circle marker.
          console.error('Highlight decode failed for this hold:', err);
        });
    }
  };

  const handleFaceTap = (volume, face, placed) => {
    if (placed) {
      setDraftHolds((prev) => prev.filter((h) => h._key !== placed._key));
      return;
    }
    const hold = withKey(faceHold(volume, face, placeType));
    setDraftHolds((prev) => [...prev, hold]);
  };

  // Heads off from the list, logbook or stats, remembering where it was
  // scrolled to for the way back.
  const leaveFor = (next) => {
    scrollSpotsRef.current[view] = window.scrollY;
    holdPageHeight();
    setView(next);
  };

  // Holding the title is a shortcut to what the password opens: the injury log,
  // or the board setup in Settings on a board without one.
  const behindPassword = INJURY_LOG ? 'tweaks' : 'settings';
  const titlePress = useLongPress(() => {
    if (tweaks.status === 'signed-in') leaveFor(behindPassword);
    else setUnlocking(true);
  });

  // Back to the board once a new photo lands -- unless you've moved on from
  // Settings while it was on its way.
  const leaveSettingsForBoard = () => setView((v) => (v === 'settings' ? 'list' : v));

  const showInjury = (id) => {
    setInjuryId(id);
    setView('injury');
  };
  const openCheckin = (id, editing = null) => setCheckinSheet({ injuryId: id, editing });

  // Closes a log (closedOn is today) or reopens it (null); true once saved.
  const setInjuryClosed = async (id, closedOn) => {
    setError('');
    try {
      await tweaks.setInjuryClosed(id, closedOn);
      return true;
    } catch (err) {
      console.error(err);
      setError("Couldn't save — check your connection and try again.");
      return false;
    }
  };

  const openProblem = (problemId, from) => {
    setSelectedId(problemId); setConfirmingDelete(false); setShowLogForm(false); setTicks([]);
    setBackTo(from);
    leaveFor('detail');
  };

  const toggleLogbookDay = (date) => {
    setOpenLogbookDays((prev) => {
      const next = new Set(prev);
      if (!next.delete(date)) next.add(date);
      return next;
    });
  };

  const startNewProblem = () => {
    setDraftHolds([]); setName(''); setGrade(''); setSetter(currentClimber?.name || ''); setNotes(''); setPlaceType('start');
    setEditingId(null);
    setError('');
    holdPageHeight();
    setView('new');
  };

  // Holds and details are edited separately -- 'new' with an editingId is the
  // hold editor (details carried through unchanged), 'edit-details' is just the
  // form, which skips loading highlight mode and keeps the saved highlight.
  const startEditProblem = (problem, part) => {
    setEditingId(problem.id);
    setDraftHolds(problem.holds.map(withKey));
    setName(problem.name); setGrade(problem.grade || ''); setSetter(problem.setter || ''); setNotes(problem.notes || '');
    setError('');
    setView(part === 'holds' ? 'new' : 'edit-details');
  };

  // After a save: outline the holds just placed, for the hold map. Runs on its
  // own once the save is done -- never awaited, never able to fail the save.
  const rememberOutlines = (holds, photoUrl) => {
    const emb = embeddingRef.current;
    if (!emb || !board || photoUrl !== board.photo_url) return;
    const { id: boardId } = board;
    const known = problems;
    setTimeout(async () => {
      const rows = [];
      try {
        // The saved list, not the screen's copy, decides what's already covered.
        const have = await listHolds(boardId, photoUrl);
        if (holdsPhotoRef.current === photoUrl) setHoldOutlines(have);
        const wanted = outlinesForSavedHolds(holds, {
          problems: known, photoUrl, outlines: have, aspect: emb.height / emb.width, toOutline: maskToOutline,
        });
        for (const outline of wanted) rows.push(await addHold(boardId, photoUrl, outline));
      } catch (err) {
        console.error('Could not save the hold outlines:', err);
      }
      if (rows.length && holdsPhotoRef.current === photoUrl) setHoldOutlines((cur) => [...(cur ?? []), ...rows]);
    }, 0);
  };

  // "Wrong shape?": swap one outline for a round one per hold its taps make.
  // The circles go in first, then the outline comes out: a shape beats a
  // circle, so nothing changes until the delete, and a failed add leaves the
  // taps on the old outline rather than on nothing.
  const splitHold = async (outlineId) => {
    try {
      const target = (holdOutlines ?? []).find((o) => o.id === outlineId);
      if (!target) return;
      const photoUrl = board.photo_url;
      const photoProblems = await listPhotoProblems(board.id, photoUrl);
      const aspect = await loadPhotoAspect(photoUrl);
      const circles = splitOutline(target.outline, photoProblems, photoUrl, aspect);
      for (const circle of circles) {
        const row = await addHold(board.id, photoUrl, circle);
        setHoldOutlines((cur) => [...(cur ?? []), row]);
      }
      await deleteHold(outlineId);
      setHoldOutlines((cur) => (cur ?? []).filter((o) => o.id !== outlineId));
    } catch (err) {
      console.error('Could not split the hold:', err);
      throw err;
    }
  };

  // "Map the holds": outline every uncovered tap. Rows land in state when the
  // run settles, so the button keeps showing its progress until then.
  const mapPhotoHolds = async (onProgress) => {
    if (mappingRef.current) return;
    mappingRef.current = true;
    const visit = statsVisitRef.current;
    const photoUrl = board.photo_url;
    let added = [];
    try {
      const [photoProblems, segment, saved] = await Promise.all([listPhotoProblems(board.id, photoUrl), loadSegmentModule(), listHolds(board.id, photoUrl)]);
      if (holdsPhotoRef.current === photoUrl) setHoldOutlines(saved);
      ({ added } = await mapHolds({
        boardId: board.id, photoUrl, problems: photoProblems, outlines: saved, segment, addHold,
        onProgress, isCancelled: () => statsVisitRef.current !== visit,
      }));
    } catch (err) {
      console.error('Could not map the holds:', err);
      added = err.added ?? [];
      throw err;
    } finally {
      if (added.length && holdsPhotoRef.current === photoUrl) setHoldOutlines((cur) => [...(cur ?? []), ...added]);
      mappingRef.current = false;
    }
  };

  const saveProblem = async () => {
    const validationError = validateDraft({ name, holds: draftHolds });
    if (validationError) { setError(validationError); return; }
    setSaving(true);
    setError('');
    try {
      const cleanHolds = draftHolds.map(cleanHold);
      // Faces are drawn from their own outline and never segmented, so only the
      // other holds decide whether there's a complete highlight image to save.
      const segmented = draftHolds.filter((h) => !h.face);
      const allMasked = segmented.length > 0 && segmented.every((h) => h._mask);

      if (fixing) {
        await saveFix(cleanHolds, allMasked ? segmented : null);
      } else if (editingId) {
        let updated = await updateProblem(editingId, { name, grade, setter, notes, holds: cleanHolds });
        if (allMasked) {
          try {
            const blob = await segmentModule.compositeMaskBlob(
              segmented.map((h) => ({ mask: h._mask, color: HOLD_COLORS[h.type] })),
              embeddingRef.current.width,
              embeddingRef.current.height
            );
            updated = await uploadProblemMask(editingId, blob);
          } catch (maskErr) {
            console.error(maskErr);
            // Problem is already saved -- it just falls back to circle markers.
          }
        }
        setProblems((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
      } else {
        let problem = await createProblem(board.id, { name, grade, setter, notes, holds: cleanHolds, photoUrl: board.photo_url });

        if (allMasked) {
          try {
            const blob = await segmentModule.compositeMaskBlob(
              segmented.map((h) => ({ mask: h._mask, color: HOLD_COLORS[h.type] })),
              embeddingRef.current.width,
              embeddingRef.current.height
            );
            problem = await uploadProblemMask(problem.id, blob);
          } catch (maskErr) {
            console.error(maskErr);
            // Problem is already saved -- it just falls back to circle markers.
          }
        }

        setProblems((prev) => [problem, ...prev]);
        // An old search would hide the problem just saved.
        setSearch('');
      }
      rememberOutlines(draftHolds, fixing?.photoUrl || editingProblem?.photo_url || board.photo_url);
      // Otherwise the just-saved problem's holds keep overlaying the board
      // photo on the list view, since it's still the "selected"/"editing"
      // problem even though we've navigated away from it.
      setSelectedId(null);
      setEditingId(null);
      setView(fixing ? 'move-check' : 'list');
      setFixing(null);
    } catch (err) {
      console.error(err);
      setError(`Could not ${editingId ? 'update' : 'save'} that problem — check your connection and try again.`);
    }
    setSaving(false);
  };

  // --- Moving problems onto a new board photo ---------------------------------
  const alignments = board?.alignments || [];
  const older = olderPhotos(problems, board?.photo_url);
  const moveCount = older.reduce((sum, o) => sum + o.count, 0);
  const hasMoved = problems.some((p) => p.moved_from?.length);
  const lineUpFor = (from) => alignments.find((a) => a.from === from && a.to === board?.photo_url) ?? null;
  const moveAlignment = moveFrom ? lineUpFor(moveFrom) : null;
  const moveH = moveAlignment ? solveHomography(moveAlignment.pairs) : null;
  const moveList = moveAlignment ? checkList(shownProblems, moveAlignment) : [];
  // Volume holds go onto their sides as marked on the new photo, so a volume
  // re-marked there carries every problem set on it over.
  const onNewSides = { volumes, to: moveAlignment?.to };
  // The problem being fixed, and how it was on the old photo -- for one
  // that's already moved, the version its move kept.
  const fixProblem = fixing ? problems.find((p) => p.id === fixing.problemId) : null;
  const fixBefore = fixProblem && moveAlignment && isMovedBy(fixProblem, moveAlignment)
    ? fixProblem.moved_from[fixProblem.moved_from.length - 1]
    : fixProblem;

  // Done in the check: moved -- and, while checking them all again, looked at again.
  const doneIn = (alignment, again) => (p) => isMovedBy(p, alignment) && (!again || again.has(p.id));
  // The first problem still to do at or after `from` (wrapping round); where
  // it is now when everything's done.
  const nextWaiting = (list, alignment, from = 0, again = checkAgain) =>
    nextToCheck(list, doneIn(alignment, again), from) ?? Math.min(from, Math.max(list.length - 1, 0));

  const startMove = (from) => {
    setMoveFrom(from);
    setMoveError('');
    const saved = lineUpFor(from);
    const again = saved ? loadCheckAgain(from, saved.to) : null;
    setCheckAgain(again);
    if (saved) {
      setMoveIndex(nextWaiting(checkList(problems, saved), saved, 0, again));
      leaveFor('move-check');
    } else {
      leaveFor('move-lineup');
    }
  };

  const keepCheckAgain = (again) => {
    setCheckAgain(again);
    saveCheckAgain(moveAlignment.from, moveAlignment.to, again);
  };

  // While checking them all again, notes a problem as done; the ids to go on with.
  const markChecked = (id) => {
    if (!checkAgain) return null;
    const again = new Set(checkAgain).add(id);
    keepCheckAgain(again);
    return again;
  };

  const handleCheckAgain = () => {
    const again = new Set();
    keepCheckAgain(again);
    setMoveError('');
    setMoveIndex(nextWaiting(moveList, moveAlignment, 0, again));
  };

  const leaveCheck = () => {
    // Leaving once every problem's been checked again ends that check.
    if (checkAgain && moveList.every(doneIn(moveAlignment, checkAgain))) keepCheckAgain(null);
    setView('settings');
  };

  const openMoveProblems = () => {
    if (older.length > 1) { setMoveError(''); leaveFor('move-pick'); return; }
    // Nothing left to move: the latest line-up onto this photo, for putting back.
    const from = older[0]?.photoUrl ?? [...alignments].reverse().find((a) => a.to === board?.photo_url)?.from;
    if (from) startMove(from);
  };

  // The screen is locked while a move saves, so `problems` here is current;
  // the state update still goes through prev in case anything else landed.
  const replaceProblem = (updated) => {
    setProblems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    return problems.map((p) => (p.id === updated.id ? updated : p));
  };

  const handleSaveLineUp = async (pairs) => {
    const H = solveHomography(pairs);
    if (!H) return;
    const from = moveFrom;
    const to = board.photo_url;
    const prev = lineUpFor(from);
    const sidesBefore = prev?.sidesBefore ?? sidesOnPhoto(volumes, from);
    const prevH = prev ? solveHomography(prev.pairs) : null;
    const entry = { from, to, pairs, sidesBefore, saved_at: new Date().toISOString() };
    setSavingLineUp(true);
    setMoveError('');
    try {
      const movedVolumes = moveSides(volumes, sidesBefore, { from, to, H, prevH });
      const sidesMoved = JSON.stringify(movedVolumes) !== JSON.stringify(volumes);
      setBoard(await saveAlignments(board.id, upsertAlignment(alignments, entry), sidesMoved ? movedVolumes : null));
      setMoveIndex(nextWaiting(checkList(problems, entry), entry));
      setView('move-check');
    } catch (err) {
      console.error(err);
      setMoveError('Could not save the line-up — check your connection and try again.');
    }
    setSavingLineUp(false);
  };

  const handleAcceptMove = async (problem) => {
    setMoveBusyId(problem.id);
    setMoveError('');
    try {
      const holds = problem.holds.map((h) => moveHold(moveH, h, onNewSides));
      const maskUrl = problem.mask_url
        ? await uploadMaskFile(problem.id, await warpMaskBlob(problem.mask_url, moveAlignment.to, moveH))
        : null;
      const updated = await moveProblem(problem.id, movedFields(problem, { photoUrl: moveAlignment.to, holds, maskUrl }, new Date().toISOString()));
      const next = replaceProblem(updated);
      const again = markChecked(problem.id);
      const list = checkList(next, moveAlignment);
      setMoveIndex(nextWaiting(list, moveAlignment, list.findIndex((p) => p.id === problem.id) + 1, again));
    } catch (err) {
      console.error(err);
      setMoveError('Could not move that problem — check your connection and try again.');
    }
    setMoveBusyId(null);
  };

  // Checking again, a moved problem that looks right: its volume holds go
  // onto their sides as marked now -- nothing to save if they're there already.
  const handleLooksGood = async (problem) => {
    setMoveBusyId(problem.id);
    setMoveError('');
    try {
      const holds = problem.holds.map((h) => onCurrentSide(h, onNewSides));
      const changed = holds.some((h, i) => h !== problem.holds[i]);
      const next = changed
        ? replaceProblem(await moveProblem(problem.id, recheckedFields(problem, { holds, maskUrl: problem.mask_url ?? null })))
        : problems;
      const again = markChecked(problem.id);
      const list = checkList(next, moveAlignment);
      setMoveIndex(nextWaiting(list, moveAlignment, list.findIndex((p) => p.id === problem.id) + 1, again));
    } catch (err) {
      console.error(err);
      setMoveError('Could not save that problem — check your connection and try again.');
    }
    setMoveBusyId(null);
  };

  const handlePutBack = async (problem) => {
    setMoveBusyId(problem.id);
    setMoveError('');
    try {
      replaceProblem(await moveProblem(problem.id, putBackFields(problem)));
    } catch (err) {
      console.error(err);
      setMoveError('Could not put that problem back — check your connection and try again.');
    }
    setMoveBusyId(null);
  };

  const handleFixMove = (problem) => {
    setMoveError('');
    setPeekOld(false);
    setFixing({ problemId: problem.id, photoUrl: moveAlignment.to });
    // One already moved is on the new photo: only its volume holds catch up.
    const moved = isMovedBy(problem, moveAlignment);
    const holds = problem.holds.map((h) => (moved ? onCurrentSide(h, onNewSides) : moveHold(moveH, h, onNewSides)));
    startEditProblem({ ...problem, holds }, 'holds');
  };

  // Save in the hold editor while fixing: the problem moves with the holds as
  // re-placed on the new photo (or, already moved, just takes them), and the
  // check goes on to the next one.
  const saveFix = async (cleanHolds, segmented) => {
    const problem = problems.find((p) => p.id === fixing.problemId);
    let maskUrl = null;
    if (segmented) {
      try {
        const blob = await segmentModule.compositeMaskBlob(
          segmented.map((h) => ({ mask: h._mask, color: HOLD_COLORS[h.type] })),
          embeddingRef.current.width,
          embeddingRef.current.height
        );
        maskUrl = await uploadMaskFile(problem.id, blob);
      } catch (maskErr) {
        console.error(maskErr);
        // Moves anyway -- it just falls back to circle markers.
      }
    }
    const alignment = lineUpFor(moveFrom);
    const fields = isMovedBy(problem, alignment)
      ? recheckedFields(problem, { holds: cleanHolds, maskUrl })
      : movedFields(problem, { photoUrl: fixing.photoUrl, holds: cleanHolds, maskUrl }, new Date().toISOString());
    const next = replaceProblem(await moveProblem(problem.id, fields));
    const again = markChecked(problem.id);
    const list = checkList(next, alignment);
    setMoveIndex(nextWaiting(list, alignment, list.findIndex((p) => p.id === problem.id) + 1, again));
  };

  const saveDetails = async () => {
    if (!name.trim()) { setError('Give the problem a name first.'); return; }
    setSaving(true);
    setError('');
    try {
      // No holds passed, so updateProblem leaves the holds and mask_url alone.
      const updated = await updateProblem(editingId, { name, grade, setter, notes });
      setProblems((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
      setSelectedId(null);
      setEditingId(null);
      setView('list');
    } catch (err) {
      console.error(err);
      setError('Could not update that problem — check your connection and try again.');
    }
    setSaving(false);
  };

  // Rob's one tap: the grey grade the votes give a problem becomes its real one.
  const confirmGrade = async (problem) => {
    setSavingGrade(true);
    setError('');
    try {
      const updated = await setProblemGrade(problem.id, problem.shownGrade);
      setProblems((prev) => prev.map((p) => (p.id === problem.id ? updated : p)));
    } catch (err) {
      console.error(err);
      setError('Could not set the grade — check your connection and try again.');
    }
    setSavingGrade(false);
  };

  const handleVote = async (problemId, next) => {
    setSavingVote(true);
    setError('');
    try {
      const row = await saveVote(problemId, currentClimber.name, next);
      setBoardVotes((prev) => replaceVote(prev, problemId, currentClimber.name, row));
    } catch (err) {
      console.error(err);
      setError('Could not save your vote — check your connection and try again.');
    }
    setSavingVote(false);
  };

  // Flips straight away and saves in the background; a failed save flips back.
  const handleToggleWorked = async (problemId) => {
    if (!currentClimber || savingWorkedRef.current.has(problemId)) return;
    const name = currentClimber.name;
    const date = todayISO();
    const row = { problem_id: problemId, climber: name, worked_on: date };
    const isRow = (s) => s.problem_id === problemId && s.climber === name && s.worked_on === date;
    const undoing = workedOn(projectSessions, problemId, name, date);
    savingWorkedRef.current.add(problemId);
    setError('');
    setProjectSessions((prev) => (undoing ? prev.filter((s) => !isRow(s)) : [...prev, row]));
    try {
      if (undoing) await removeProjectSession(problemId, name, date);
      else await addProjectSession(problemId, name, date);
    } catch (err) {
      console.error(err);
      setProjectSessions((prev) => (undoing ? [...prev, row] : prev.filter((s) => !isRow(s))));
      setError('Could not save that — check your connection and try again.');
    }
    savingWorkedRef.current.delete(problemId);
  };

  const startLogTick = () => {
    setTickDate(new Date().toISOString().slice(0, 10));
    setTickNotes('');
    setTickIsFlash(false);
    setTickVote({ grade: null, feel: null, stars: null });
    setShowLogForm(true);
  };

  const handleAddTick = async (problemId) => {
    if (!tickDate) return;
    setLoggingTick(true);
    setError('');
    let sent = false;
    try {
      const created = await createTick(problemId, { sentOn: tickDate, notes: tickNotes, sentBy: currentClimber?.name, flash: tickIsFlash });
      setTicks((prev) => [created, ...prev]);
      setBoardTicks((prev) => [...prev, created]);
      setProblems((prev) => applySend(prev, problemId, created.sent_on));
      setShowLogForm(false);
      sent = true;
    } catch (err) {
      console.error(err);
      setError('Could not log that send — check your connection and try again.');
    }
    // The vote is saved on its own, so a vote failure never reads as a failed send.
    if (sent && (tickVote.grade || tickVote.stars)) {
      const name = currentClimber?.name;
      try {
        const existing = voteFor(boardVotes, problemId, name);
        // A grade and its feel travel together: a picked chip wins whole, even with a null feel.
        const picked = tickVote.grade != null;
        const row = await saveVote(problemId, name, {
          grade: picked ? tickVote.grade : existing?.grade ?? null,
          feel: picked ? tickVote.feel ?? null : existing?.feel ?? null,
          stars: tickVote.stars ?? existing?.stars ?? null,
        });
        setBoardVotes((prev) => replaceVote(prev, problemId, name, row));
      } catch (err) {
        console.error(err);
        setError("Your send is logged, but your vote didn't save. You can add it from the problem page.");
      }
    }
    setLoggingTick(false);
  };

  const handleDeleteTick = async (problemId, tickId) => {
    try {
      await deleteTick(tickId);
      const remaining = ticks.filter((t) => t.id !== tickId);
      setTicks(remaining);
      setBoardTicks((prev) => prev.filter((t) => t.id !== tickId));
      setProblems((prev) => prev.map((p) => (p.id === problemId ? {
        ...p,
        send_count: remaining.length,
        last_sent_on: remaining.length ? remaining.reduce((max, t) => (t.sent_on > max ? t.sent_on : max), remaining[0].sent_on) : null,
      } : p)));
    } catch (err) {
      console.error(err);
      setError('Could not delete that log entry — check your connection and try again.');
    }
  };

  const handleSaveWarmup = async (rungs) => {
    setSavingWarmup(true);
    setError('');
    try {
      const updated = await saveWarmup(board.id, rungs);
      setBoard(updated);
      setView('warmup');
    } catch (err) {
      console.error(err);
      setError('Could not save the warm-up — check your connection and try again.');
    }
    setSavingWarmup(false);
  };

  const handleSaveVolumes = async (next) => {
    setSavingVolumes(true);
    setError('');
    let saved = false;
    try {
      setBoard(await saveVolumes(board.id, next));
      saved = true;
    } catch (err) {
      console.error(err);
      setError('Could not save the volumes — check your connection and try again.');
    }
    setSavingVolumes(false);
    return saved;
  };

  // A failed save leaves marking open with its points, so Done (or another
  // tap, for a pin) retries without starting over.
  const finishMarking = async (points) => {
    if (await handleSaveVolumes(setFace(volumes, marking.volumeId, marking.faceId, points, board.photo_url))) {
      setMarking(null);
    }
  };

  const handleWarmupSend = async (problemId) => {
    setError('');
    try {
      const created = await createTick(problemId, { sentOn: todayISO(), notes: '', sentBy: currentClimber?.name });
      setBoardTicks((prev) => [...prev, created]);
      setProblems((prev) => applySend(prev, problemId, created.sent_on));
      return true;
    } catch (err) {
      console.error(err);
      setError('Could not log that send — check your connection and try again.');
      return false;
    }
  };

  const handleFinishWarmup = async ({ feel, notes, problemIds, sentIds }) => {
    setError('');
    try {
      const session = await createWarmupSession(board.id, {
        doneOn: todayISO(), climbedBy: currentClimber?.name, feel, problemIds, sentIds, notes,
      });
      setWarmupSessions((prev) => [session, ...prev].slice(0, 10));
      setView('warmup');
      return true;
    } catch (err) {
      console.error(err);
      setError('Could not save that warm-up — check your connection and try again.');
      return false;
    }
  };

  const handleDeleteWarmupSession = async (id) => {
    setError('');
    try {
      await deleteWarmupSession(id);
      setWarmupSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      console.error(err);
      setError('Could not delete that warm-up — check your connection and try again.');
    }
  };

  const handleDelete = async (id) => {
    try {
      const problem = problems.find((p) => p.id === id);
      await deleteProblem(id);
      setProblems((prev) => prev.filter((p) => p.id !== id));
      setConfirmingDelete(false);
      setView('list');
      setDeletedProblem(problem || null);
    } catch (err) {
      console.error(err);
      setError('Could not delete that problem — check your connection and try again.');
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedProblem) return;
    try {
      const restored = await restoreProblem(deletedProblem.id);
      setProblems((prev) => [restored, ...prev]);
      setDeletedProblem(null);
    } catch (err) {
      console.error(err);
      setError('Could not undo that delete — check your connection and try again.');
    }
  };

  const currentClimber = climbers.find((c) => c.id === currentClimberId) || null;
  const selected = shownProblems.find((p) => p.id === selectedId);
  const selectedStars = selected ? starSummary(selected, counted) : null;
  const selectedGradeVotes = selected ? gradeVoteCounts(selected.id, counted) : [];
  const myVote = selected && currentClimber ? voteFor(boardVotes, selected.id, currentClimber.name) : null;
  const currentInjury = tweaks.injuries.find((i) => i.id === injuryId) || null;
  const sheetInjury = checkinSheet ? tweaks.injuries.find((i) => i.id === checkinSheet.injuryId) || null : null;
  // The screens behind the password, none of which shows the board photo.
  const isTweaksView = view === 'tweaks' || view.startsWith('injury') || view.startsWith('move');
  // A session that runs out on one of them brings the password sheet back.
  const sessionGone = isTweaksView && tweaks.status === 'signed-out';
  // Where the Back link goes from a screen (`fix`: moving a problem's holds).
  const backTargetOf = (v, fix) => (v === 'tweaks' || v === 'settings' ? 'list'
    : v === 'volumes' || v.startsWith('move') ? 'settings'
    : v === 'injury' || v === 'injury-new' ? 'tweaks'
    : v === 'new' && fix ? 'move-check'
    : v === 'injury-edit' && currentInjury ? 'injury'
    : v === 'detail' ? backTo
    : 'list');
  const backTarget = backTargetOf(view, fixing);
  const backLabel = backTarget === 'tweaks' ? 'Injury log'
    : backTarget === 'settings' ? 'Settings'
    : backTarget === 'move-check' ? 'Move problems'
    : backTarget === 'injury' ? injuryTitle(currentInjury)
    : backTarget === 'logbook' ? 'Logbook'
    : backTarget === 'stats' ? 'Stats'
    : 'Board';
  // The header's Back link. Android's back button and the iOS edge swipe do
  // the same, so all three land in the same place.
  const goBack = () => {
    setSelectedId(null); setEditingId(null); setFixing(null);
    holdPageHeight();
    setView(backTarget);
  };
  // Closing the password sheet: one that came back because the session ran
  // out on a screen behind it also leaves that screen, since it's locked again.
  const closeUnlock = () => {
    setUnlocking(false);
    if (isTweaksView) {
      setCheckinSheet(null);
      setView('list');
    }
  };
  // The running warm-up has no Back link -- it ends with its own Discard or Finish.
  const canGoBack = view !== 'list' && view !== 'warmup-run';
  const menuOpen = menuTop !== null;
  const sheetOpen = !!sheetInjury || unlocking || sessionGone || pickingClimber || menuOpen;
  // Android back closes an open sheet first, rather than leaving the screen
  // underneath with the sheet still up.
  const handleSystemBack = () => {
    if (sheetInjury) setCheckinSheet(null);
    else if (unlocking || sessionGone) closeUnlock();
    else if (pickingClimber) setPickingClimber(false);
    else if (menuOpen) setMenuTop(null);
    else if (canGoBack) goBack();
  };
  // How many backs it takes to reach the list from here -- an open sheet is one
  // more -- so Android's back walks the same way as the Back link.
  let backDepth = sheetOpen ? 1 : 0;
  for (let v = view, fix = fixing; v !== 'list' && backDepth < 10; v = backTargetOf(v, fix), fix = null) {
    backDepth += 1;
  }
  useSystemBack(backDepth, handleSystemBack);
  useEdgeSwipeBack(canGoBack && !sheetOpen, goBack, pageRef);
  // With nobody picked, Unsent falls back to unsent by anyone.
  const visibleProblems = sortAndFilterProblems(shownProblems, {
    sort, unsentOnly, search, sentIds: currentClimber ? sentProblemIds(boardTicks, currentClimber.name) : null,
  });
  // Projects are the picked climber's own; with nobody picked there are none.
  // Dated by the same clock as sends, so sessions to send always line up.
  const projectToday = todayISO();
  const myProjects = yourProjects(shownProblems, projectSessions, boardTicks, currentClimber?.name ?? null, projectToday);
  const mySessionsToSend = sessionsToSend(projectSessions, boardTicks, currentClimber?.name ?? null);
  const isWarmupView = view.startsWith('warmup');
  const warmupRungs = board?.warmup || [];
  const warmupFocus = isWarmupView && warmupFocusId ? problems.find((p) => p.id === warmupFocusId) || null : null;
  const lockedProblem = view === 'detail' || view === 'edit-details' ? selected : warmupFocus;
  const displayHolds = view === 'new' ? draftHolds : (lockedProblem ? lockedProblem.holds : []);
  const displayPhotoUrl = lockedProblem?.photo_url || activePhotoUrl;
  const lockedMaskUrl = lockedProblem?.mask_url;
  const detailPhotoStatus = lockedProblem ? photoStatus(lockedProblem, board) : null;
  const faceRows = view === 'new' ? facesOnPhoto(volumes, activePhotoUrl) : [];
  // The problem page's FA line: who got it, or that it's still up for grabs.
  // Nothing when the first send was logged before climber names existed.
  let faText = null;
  if (view === 'detail' && selected) {
    const fa = firstAscents(problems, boardTicks).get(selected.id);
    if (fa === undefined) faText = 'No FA yet · up for grabs';
    else if (fa) faText = `FA ${fa.climber} · ${formatShortDate(fa.date)}`;
  }

  if (loading) {
    return (
      <div style={{ background: 'var(--bg)', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{fontImport}</style>
        <Loader2 className="animate-spin" color="#EDEAE3" size={28} />
      </div>
    );
  }

  return (
    <div ref={pageRef} style={{ background: 'var(--bg)', minHeight: '100vh', fontFamily: "'Inter', sans-serif", color: '#EDEAE3' }}>
      <style>{fontImport}</style>

      {sheetInjury && (
        <CheckinSheet
          key={checkinSheet.injuryId + (checkinSheet.editing?.id ?? 'new')}
          injury={sheetInjury}
          checkins={checkinsFor(tweaks.checkins, checkinSheet.injuryId)}
          boardDays={ownerBoardDays}
          today={localDate()}
          editing={checkinSheet.editing}
          onSave={tweaks.saveCheckin}
          onDelete={tweaks.deleteCheckin}
          onClose={() => setCheckinSheet(null)}
        />
      )}

      {/* After the check-in sheet, so it sits on top of one left open. */}
      {(unlocking || sessionGone) && (
        <UnlockSheet
          onUnlock={async (pw) => {
            const ok = await tweaks.signIn(pw);
            if (ok) {
              setUnlocking(false);
              // Unlocked from Settings, the setup tools appear right there.
              if (!isTweaksView && view !== 'settings') leaveFor(behindPassword);
              // The injury log reloads itself once signed in; an injury screen needs telling.
              else if (view.startsWith('injury')) tweaks.refresh();
            }
            return ok;
          }}
          onClose={closeUnlock}
        />
      )}

      {menuOpen && (
        <MainMenu
          top={menuTop}
          climberName={currentClimber?.name}
          onClimber={pickClimber}
          onWarmup={() => { setWarmupFocusId(null); leaveFor('warmup'); }}
          onLogbook={() => leaveFor('logbook')}
          onStats={() => leaveFor('stats')}
          onInjuryLog={INJURY_LOG && tweaks.status === 'signed-in' ? () => leaveFor('tweaks') : null}
          onSettings={() => leaveFor('settings')}
          onClose={() => setMenuTop(null)}
        />
      )}

      {pickingClimber && (
        <ClimberSheet
          climbers={climbers}
          currentId={currentClimberId}
          newName={newClimberName}
          onNewNameChange={setNewClimberName}
          onAdd={handleAddClimber}
          onSelect={handleSelectClimber}
          adding={addingClimber}
          error={climberError}
          onClose={() => setPickingClimber(false)}
        />
      )}

      <div style={{ padding: '20px 20px 14px', borderBottom: '1px solid var(--line-soft)', position: 'sticky', top: 0, background: 'var(--bg-glass)', backdropFilter: 'blur(6px)', zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {view === 'list' ? (
            <FitTitle {...titlePress}>{title}</FitTitle>
          ) : view === 'warmup-run' ? (
            <h1 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 32, letterSpacing: 1.5, margin: 0, color: '#EDEAE3' }}>WARM-UP</h1>
          ) : (
            <button onClick={goBack} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: 'var(--link)', fontFamily: "'Inter'", fontWeight: 600, fontSize: 15, cursor: 'pointer', padding: 0 }}>
              <ChevronLeft size={18} /> {backLabel}
            </button>
          )}
          {view === 'list' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button onClick={startNewProblem} disabled={!board?.photo_url} style={{
              display: 'flex', alignItems: 'center', gap: 6, background: board?.photo_url ? 'var(--accent)' : 'var(--line)', color: '#17181A',
              border: 'none', borderRadius: 8, padding: '9px 14px', fontWeight: 700, fontSize: 14, cursor: board?.photo_url ? 'pointer' : 'not-allowed',
            }}>
              <Plus size={16} /> New problem
            </button>
            <button
              onClick={(e) => setMenuTop(e.currentTarget.getBoundingClientRect().bottom)}
              aria-label="Menu"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', color: '#EDEAE3',
                border: '1px solid var(--line)', borderRadius: 8, width: 38, height: 38, padding: 0, cursor: 'pointer', flexShrink: 0,
              }}
            >
              <Menu size={20} />
            </button>
            </div>
          )}
        </div>
      </div>

      {(pull > 0 || refreshing) && (
        <div aria-hidden="true" style={{ height: refreshing ? 44 : pull, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {refreshing ? (
            <Loader2 size={18} className="animate-spin" color="#8b8d91" />
          ) : (
            <RefreshCw size={18} color={pull >= PULL_THRESHOLD ? 'var(--link)' : '#8b8d91'} style={{ transform: `rotate(${pull * 4}deg)` }} />
          )}
        </div>
      )}

      <div style={{ padding: 20, maxWidth: 640, margin: '0 auto' }}>
        {view !== 'logbook' && view !== 'stats' && view !== 'settings' && !isTweaksView && (
        <div
          ref={imgWrapRef}
          onClick={handleImageClick}
          style={{
            position: 'relative', width: '100%', borderRadius: 14, overflow: 'hidden',
            background: 'var(--card)', border: '1px solid var(--line-soft)',
            cursor: view === 'new' || (view === 'volumes' && marking) ? 'crosshair' : 'default', minHeight: displayPhotoUrl ? undefined : 220,
          }}
        >
          {displayPhotoUrl ? (
            <img
              src={displayPhotoUrl}
              alt="Climbing board"
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w && h) setPhotoShapes((prev) => (prev[displayPhotoUrl] ? prev : { ...prev, [displayPhotoUrl]: `${w} / ${h}` }));
              }}
              style={{ width: '100%', display: 'block', aspectRatio: photoShapes[displayPhotoUrl] }}
              draggable={false}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 220, gap: 10, color: '#6d6f73' }}>
              <Camera size={30} />
              <span style={{ fontSize: 13.5 }}>No board photo yet</span>
            </div>
          )}
          {/* Only behind a set problem: setting one needs the board at its clearest. */}
          {lockedProblem && displayPhotoUrl && holdLook.dim > 0 && (
            <div data-testid="photo-dim" style={{ position: 'absolute', inset: 0, background: '#000', opacity: holdLook.dim / 100, pointerEvents: 'none' }} />
          )}
          {/* Faces go underneath, so a bolt-on highlighted on top of a face stays visible. */}
          {displayHolds.map((h, i) => (
            h.face && !isPinned(h.face) ? <FaceShape key={`face-${i}`} points={h.face.points} color={holdLook.colours[h.type]} fillOpacity={holdLook.strength / 100} /> : null
          ))}
          {lockedMaskUrl ? (
            <HoldHighlight src={lockedMaskUrl} look={holdLook} />
          ) : (
            displayHolds.map((h, i) => (
              h.face ? null : h._maskUrl ? (
                <HoldHighlight key={i} src={h._maskUrl} />
              ) : (
                <ChalkRing key={i} x={h.x} y={h.y} color={holdLook.colours[h.type]} label={h.type === 'hold' ? String(i + 1) : ''} />
              )
            ))
          )}
          {displayHolds.map((h, i) => <PinnedFace key={`pin-${i}`} hold={h} color={holdLook.colours[h.type]} volumes={volumes} />)}
          {view === 'volumes' && <VolumeMarks volumes={volumes} photoUrl={board?.photo_url} marking={marking} />}
          {view === 'new' && peekOld && fixProblem && moveH && (
            <OldProblem photoUrl={fixBefore.photo_url} maskUrl={fixBefore.mask_url} holds={fixBefore.holds} H={moveH} size={peekSize} colors={HOLD_COLORS} />
          )}
          {view === 'new' && !embeddingReady && !segmentUnavailable && (
            <div style={{
              position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
              display: 'flex', alignItems: 'center', gap: 8, background: '#17181Ae6', color: '#EDEAE3',
              padding: '10px 16px', borderRadius: 10, border: '1px solid var(--line)', fontSize: 13.5,
              fontWeight: 600, pointerEvents: 'none', textAlign: 'center',
            }}>
              <Loader2 size={15} className="animate-spin" /> Preparing highlight mode…
            </div>
          )}
        </div>
        )}

        {view === 'list' && !board?.photo_url && (
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <label style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              border: '1px dashed var(--line)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5,
              color: '#a9abaf', cursor: 'pointer',
            }}>
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
              Upload a photo of your board
              <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
            </label>
          </div>
        )}

        {view === 'list' && deletedProblem && (
          <div style={{
            marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 14px',
          }}>
            <span style={{ fontSize: 13.5, color: '#c7c8cb' }}>Problem deleted</span>
            <button onClick={handleUndoDelete} style={{
              background: 'none', border: 'none', color: 'var(--link)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer',
            }}>Undo</button>
          </div>
        )}

        {error && <p style={{ color: '#D9552B', fontSize: 13, marginTop: 10 }}>{error}</p>}

        {(view === 'new' || view === 'edit-details') && (
          <div style={{ marginTop: 16 }}>
            {view === 'new' && (
              <>
                {fixProblem && moveH && (
                  <button
                    onPointerDown={() => {
                      const wrap = imgWrapRef.current;
                      setPeekSize({ width: wrap?.clientWidth ?? 0, height: wrap?.clientHeight ?? 0 });
                      setPeekOld(true);
                    }}
                    onPointerUp={() => setPeekOld(false)}
                    onPointerCancel={() => setPeekOld(false)}
                    onPointerLeave={() => setPeekOld(false)}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      width: '100%', marginTop: -6, marginBottom: 14, padding: '10px 0', borderRadius: 8,
                      background: peekOld ? 'var(--line)' : 'transparent', color: '#EDEAE3', border: '1px solid var(--line)',
                      fontSize: 13.5, fontWeight: 700, cursor: 'pointer', touchAction: 'none',
                      userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
                    }}
                  >Hold to see the old problem</button>
                )}
                <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  {['start', 'hold', 'foot', 'finish'].map((t) => (
                    <button key={t} onClick={() => setPlaceType(t)} style={{
                      flex: 1, padding: '9px 0', borderRadius: 8, fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase',
                      letterSpacing: 0.5, border: `1.5px solid ${holdLook.colours[t]}`,
                      background: placeType === t ? holdLook.colours[t] : 'transparent',
                      color: placeType === t ? '#17181A' : holdLook.colours[t], cursor: 'pointer',
                    }}>{t}</button>
                  ))}
                </div>
                <FaceButtons rows={faceRows} holds={draftHolds} volumes={volumes} colors={holdLook.colours} onTap={handleFaceTap} />
                <p style={{ fontSize: 12.5, color: '#8b8d91', marginTop: -6, marginBottom: 16 }}>
                  Pick a hold type, then tap the board photo above to place one — tap a placed hold to remove it.
                </p>
                {segmentUnavailable && (
                  <p style={{ fontSize: 12.5, color: '#8b8d91', marginTop: -10, marginBottom: 16 }}>
                    Highlight mode unavailable on this device — holds will show as markers instead.
                  </p>
                )}
              </>
            )}

            {!(view === 'new' && editingId) && (
              <>
                <Field label="Problem name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gaston Traverse" style={inputStyle} /></Field>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ flex: 1 }}><Field label="Grade">
                    <select aria-label="Grade" value={grade} onChange={(e) => setGrade(e.target.value)} style={inputStyle}>
                      <option value="">No grade</option>
                      {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {editingId && grade === '' && provisionalGrade(editingId, counted) && (
                      <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#8b8d91' }}>{`Votes say ${provisionalGrade(editingId, counted)}`}</p>
                    )}
                  </Field></div>
                  <div style={{ flex: 1 }}><Field label="Set by"><input value={setter} onChange={(e) => setSetter(e.target.value)} placeholder="Your name" style={inputStyle} /></Field></div>
                </div>
                <Field label="Notes"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Beta, sequence, anything worth knowing" rows={3} style={{ ...inputStyle, resize: 'vertical' }} /></Field>
              </>
            )}

            <button onClick={view === 'edit-details' ? saveDetails : saveProblem} disabled={saving} style={{
              width: '100%', marginTop: 14, background: '#5C8A66', color: '#17181A', border: 'none',
              borderRadius: 10, padding: '13px 0', fontWeight: 700, fontSize: 15, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {editingId ? 'Save changes' : 'Save problem'}
            </button>
          </div>
        )}

        {view === 'list' && (
          <div style={{ marginTop: 22 }}>
            {problems.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <select aria-label="Sort problems" value={sort} onChange={(e) => setSort(e.target.value)} style={{ ...inputStyle, marginTop: 0, marginBottom: 0, width: 'auto' }}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <button type="button" aria-pressed={unsentOnly} onClick={() => setUnsentOnly((prev) => !prev)} style={{
                  background: unsentOnly ? 'var(--accent)' : 'transparent',
                  border: `1px solid ${unsentOnly ? 'var(--accent)' : 'var(--line)'}`,
                  color: unsentOnly ? '#17181A' : '#b8babd',
                  borderRadius: 999, padding: '7px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                }}>Unsent</button>
              </div>
            )}
            {/* Filters the list only, like sort and Unsent -- Your projects
                below is a shortcut and stays whole. */}
            {problems.length > 0 && (
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <Search size={16} color="#8b8d91" aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  type="search"
                  className="problem-search"
                  enterKeyHint="search"
                  // Every word has to match, so one "corrected" slang name
                  // would empty the list.
                  autoCorrect="off"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Search problems"
                  placeholder="Search problems"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  // Search on the phone keyboard just puts it away; the list
                  // is already filtered.
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  // 16px: any smaller and iOS Safari zooms the page on focus.
                  style={{ ...inputStyle, marginTop: 0, fontSize: 16, padding: '9px 38px 9px 36px', WebkitAppearance: 'none', appearance: 'none' }}
                />
                {search && (
                  <button type="button" aria-label="Clear search" onClick={() => setSearch('')} style={{
                    position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'none', border: 'none', color: '#8b8d91', cursor: 'pointer', padding: 0,
                  }}>
                    <X size={16} />
                  </button>
                )}
              </div>
            )}
            {/* Ignores the sort and Unsent: a shortcut, not a filter. */}
            {currentClimber && (
              <YourProjects
                active={myProjects.active}
                cold={myProjects.cold}
                collapsed={projectsCollapsed}
                onToggleCollapsed={toggleProjectsCollapsed}
                coldOpen={coldOpen}
                onToggleCold={() => setColdOpen((prev) => !prev)}
                onOpenProblem={(id) => openProblem(id, 'list')}
                today={projectToday}
              />
            )}
            {/* Where Your projects ends: the cards look alike, so the list needs its own start. */}
            {myProjects.active.length + myProjects.cold.length > 0 && (
              <h2 style={{ ...sectionHeading, borderTop: '1px solid var(--line)', paddingTop: 18, marginBottom: 12 }}>
                {`Problems (${visibleProblems.length})`}
              </h2>
            )}
            {problems.length === 0 && (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: '#6d6f73' }}>
                <CircleDot size={26} style={{ marginBottom: 8, opacity: 0.5 }} />
                <p style={{ fontSize: 14, margin: 0 }}>No problems set yet. Upload a photo and add your first one.</p>
              </div>
            )}
            {problems.length > 0 && visibleProblems.length === 0 && (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: '#6d6f73' }}>
                <p style={{ fontSize: 14, margin: 0 }}>
                  {!search.trim() ? 'Nothing unsent — go set something new.'
                    // With Unsent on, a match may exist and just be sent.
                    : unsentOnly ? `No unsent problems match ‘${search.trim()}’`
                    : `No problems match ‘${search.trim()}’`}
                </p>
              </div>
            )}
            {visibleProblems.map((p) => (
              <button key={p.id} onClick={() => openProblem(p.id, 'list')} style={{
                width: '100%', textAlign: 'left', background: 'var(--card)', border: '1px solid var(--line-soft)',
                borderRadius: 12, padding: '14px 16px', marginBottom: 10, cursor: 'pointer', color: '#EDEAE3',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15.5 }}>{p.name}</div>
                  <div style={{ fontSize: 12, color: '#8b8d91', marginTop: 2 }}>{p.setter ? `Set by ${p.setter}` : 'Unknown setter'}</div>
                  <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StarRating rating={starSummary(p, counted)?.stars ?? null} />
                    {p.send_count > 0 && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 700, color: '#5C8A66', textTransform: 'uppercase' }}>
                        <CheckCircle2 size={12} /> Sent ×{p.send_count}
                      </span>
                    )}
                  </div>
                </div>
                {gradeOf(p) && (
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", background: 'var(--bg)', border: `1px ${p.gradeProvisional ? 'dashed' : 'solid'} var(--line)`, color: p.gradeProvisional ? '#8b8d91' : 'var(--accent)', fontSize: 13, fontWeight: 700, padding: '4px 10px', borderRadius: 6 }}>{gradeLabel(p)}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {view === 'detail' && selected && (
          <div style={{ marginTop: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: 0.5, margin: 0 }}>{selected.name}</h2>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#8b8d91' }}>{selected.setter ? `Set by ${selected.setter}` : ''}</p>
                {faText && (
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: '#c7c8cb', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Trophy size={13} color="#C9A227" aria-hidden="true" />{faText}
                  </p>
                )}
              </div>
              {/* Signed in, you can tap a grey grade to make it real. */}
              {tweaks.status === 'signed-in' && selected.gradeProvisional ? (
                <button type="button" aria-label={`Set grade to ${gradeOf(selected)}`} disabled={savingGrade} onClick={() => confirmGrade(selected)} style={{ ...detailGradeStyle(selected), cursor: savingGrade ? 'default' : 'pointer', opacity: savingGrade ? 0.5 : 1 }}>{gradeLabel(selected)}</button>
              ) : gradeOf(selected) && (
                <span style={detailGradeStyle(selected)}>{gradeLabel(selected)}</span>
              )}
            </div>
            {/* The photo above is this problem's own snapshot, which may not be
                the board photo currently in use -- say so, since the two can
                look similar enough to mistake for each other at the wall. */}
            {detailPhotoStatus === 'stale' && (
              <p style={{ margin: '10px 0 0', fontSize: 13, color: '#8b8d91' }}>
                Set on an older board photo
              </p>
            )}
            {detailPhotoStatus === 'unknown' && (
              <p style={{ margin: '10px 0 0', fontSize: 13, color: '#D9552B' }}>
                Holds may not line up — this problem predates photo tracking
              </p>
            )}
            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 14 }}>
              <StarRating rating={selectedStars?.stars ?? null} />
              {selectedStars && !selectedStars.legacy && (
                <span style={{ fontSize: 13, color: '#8b8d91' }}>
                  {`${selectedStars.average.toFixed(1)} · ${selectedStars.count} ${selectedStars.count === 1 ? 'vote' : 'votes'}`}
                </span>
              )}
              <span style={{
                display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700,
                color: selected.send_count > 0 ? '#5C8A66' : '#8b8d91',
              }}>
                {selected.send_count > 0 ? <CheckCircle2 size={16} /> : null}
                {selected.send_count > 0 ? `Sent ×${selected.send_count}` : 'Not sent yet'}
              </span>
            </div>
            {selectedGradeVotes.length > 0 && (
              <p style={{ margin: '8px 0 0', fontSize: 13, fontFamily: "'Inter', sans-serif", color: '#8b8d91' }}>
                {`Grade votes: ${selectedGradeVotes.map((g) => `${gradeVoteLabel(g)} ×${g.count}`).join(' · ')}`}
              </p>
            )}
            {currentClimber && ticks.some((t) => t.sent_by === currentClimber.name) && (
              <div style={{ marginTop: 14 }}>
                <h3 style={sectionHeading}>Your vote</h3>
                <VotePicker
                  choices={gradeChoices(selected.grade, myVote)}
                  anyGrade={gradeNumber(selected.grade) === null}
                  grade={myVote?.grade ?? null}
                  feel={myVote?.feel ?? null}
                  stars={myVote?.stars ?? null}
                  disabled={savingVote || loggingTick}
                  onChange={(next) => handleVote(selected.id, next)}
                />
              </div>
            )}
            {faceListLines(selected.holds, volumes).length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h3 style={sectionHeading}>Volumes</h3>
                {faceListLines(selected.holds, volumes).map((line) => (
                  <div key={line} style={{ fontSize: 14, color: '#c7c8cb', lineHeight: 1.6 }}>{line}</div>
                ))}
              </div>
            )}
            {selected.notes && <p style={{ marginTop: 12, fontSize: 14, color: '#c7c8cb', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{selected.notes}</p>}

            <div style={{ marginTop: 16 }}>
              {!currentClimber ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, color: '#8b8d91' }}>Select who you are to log a send</span>
                  <button onClick={pickClimber} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--line)',
                    color: '#8b8d91', borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  }}>Pick a climber</button>
                </div>
              ) : !showLogForm ? (() => {
                const sentByMe = sentProblemIds(boardTicks, currentClimber.name).has(selected.id);
                const project = [...myProjects.active, ...myProjects.cold].find((p) => p.problem.id === selected.id);
                return (
                  <>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!sentByMe && (
                        <WorkedButton
                          worked={workedOn(projectSessions, selected.id, currentClimber.name, projectToday)}
                          onClick={() => handleToggleWorked(selected.id)}
                        />
                      )}
                      <button onClick={startLogTick} style={{
                        display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--line)',
                        color: '#8b8d91', borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                      }}><Plus size={14} /> Log a send</button>
                    </div>
                    {project && (
                      <p style={{ margin: '8px 0 0', fontSize: 13, color: '#8b8d91' }}>
                        {`${sessionsLabel(project.sessions)} · since ${shortDate(project.firstWorked, projectToday)}`}
                      </p>
                    )}
                  </>
                );
              })() : (
                <div style={{ background: 'var(--card)', border: '1px solid var(--line-soft)', borderRadius: 10, padding: 12 }}>
                  <Field label="Date">
                    {/* iOS draws a date input natively unless appearance is none, and
                        native forces box-sizing: content-box -- so width: 100% plus the
                        padding and border ran past the card. Without the native look an
                        empty date (Reset in the picker) has no text to hold the field
                        open, so minHeight keeps it the height it is with a date in. */}
                    <input aria-label="Send date" type="date" value={tickDate} onChange={(e) => setTickDate(e.target.value)} style={{ ...inputStyle, WebkitAppearance: 'none', appearance: 'none', minHeight: 41 }} />
                  </Field>
                  <Field label="Notes">
                    <textarea aria-label="Send notes" value={tickNotes} onChange={(e) => setTickNotes(e.target.value)} placeholder="Anything worth remembering" rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
                  </Field>
                  {/* Only a first send can be a flash. */}
                  {!ticks.some((t) => t.sent_by === currentClimber.name) && (
                    <>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: '#c7c8cb', marginBottom: 12, cursor: 'pointer' }}>
                        <input type="checkbox" checked={tickIsFlash} onChange={(e) => setTickIsFlash(e.target.checked)} style={{ accentColor: '#C9A227', width: 16, height: 16, margin: 0 }} />
                        <Zap size={14} color="#C9A227" /> Flashed it
                      </label>
                      <VotePicker choices={gradeChoices(selected.grade, null)} anyGrade={gradeNumber(selected.grade) === null} grade={tickVote.grade} feel={tickVote.feel} stars={tickVote.stars} disabled={loggingTick} onChange={setTickVote} />
                    </>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => handleAddTick(selected.id)} disabled={loggingTick || !tickDate} style={{
                      display: 'flex', alignItems: 'center', gap: 6, background: '#5C8A66', border: 'none',
                      color: '#17181A', borderRadius: 8, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                    }}>
                      {loggingTick ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save entry
                    </button>
                    <button onClick={() => setShowLogForm(false)} style={{
                      background: 'none', border: '1px solid var(--line)', color: '#8b8d91',
                      borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                    }}>Cancel</button>
                  </div>
                </div>
              )}

              {ticks.length > 0 && (() => {
                const firstSendId = ticks.reduce((earliest, t) => {
                  if (!earliest) return t;
                  if (t.sent_on !== earliest.sent_on) return t.sent_on < earliest.sent_on ? t : earliest;
                  // Same date -- whoever logged it into the app first (by created_at)
                  // keeps the tag, so a same-day repeat can't bump the original logger.
                  return t.created_at < earliest.created_at ? t : earliest;
                }, null)?.id;
                // A flash only counts on the climber's own first send -- the
                // same rule the logbook uses -- so backdating an earlier send
                // quietly drops it.
                const flashableIds = firstSendIds(ticks);
                return (
                  <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {ticks.map((t) => (
                      <div key={t.id} style={{
                        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8,
                        background: 'var(--sheet)', border: '1px solid var(--line-soft)', borderRadius: 8, padding: '8px 10px',
                      }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 13, fontWeight: 600 }}>
                              {t.sent_by ? `${t.sent_by} · ${formatSendDate(t.sent_on)}` : formatSendDate(t.sent_on)}
                            </span>
                            <span style={{
                              fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4,
                              color: t.id === firstSendId ? '#5C8A66' : '#8b8d91',
                            }}>{t.id === firstSendId ? 'First send' : 'Repeat'}</span>
                            {/* Only on your own first send: projects are yours alone. */}
                            {currentClimber && t.sent_by === currentClimber.name && flashableIds.has(t.id) && mySessionsToSend.has(selected.id) && (
                              <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, color: projectBlue }}>
                                {sendTagLabel(mySessionsToSend.get(selected.id))}
                              </span>
                            )}
                            {t.flash && flashableIds.has(t.id) && (
                              <span style={{
                                display: 'flex', alignItems: 'center', gap: 3, borderRadius: 999, padding: '2px 8px',
                                fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4,
                                background: '#C9A227', color: '#17181A',
                              }}><Zap size={11} />Flash</span>
                            )}
                          </div>
                          {t.notes && <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#c7c8cb', whiteSpace: 'pre-wrap' }}>{t.notes}</p>}
                        </div>
                        <button aria-label="Delete entry" onClick={() => handleDeleteTick(selected.id, t.id)} style={{
                          background: 'none', border: 'none', color: '#8b8d91', cursor: 'pointer', padding: 2,
                        }}><Trash2 size={13} /></button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
            <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {confirmingDelete ? (
                <>
                  <button onClick={() => handleDelete(selected.id)} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'var(--accent)', border: 'none',
                    color: '#17181A', borderRadius: 8, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  }}><Trash2 size={14} /> Yes, delete</button>
                  <button onClick={() => setConfirmingDelete(false)} style={{
                    background: 'none', border: '1px solid var(--line)', color: '#8b8d91',
                    borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  }}>Cancel</button>
                </>
              ) : (
                <>
                  <button onClick={() => startEditProblem(selected, 'holds')} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--line)',
                    color: '#8b8d91', borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  }}><CircleDot size={14} /> Edit holds</button>
                  <button onClick={() => startEditProblem(selected, 'details')} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--line)',
                    color: '#8b8d91', borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  }}><Pencil size={14} /> Edit details</button>
                  <button onClick={() => setConfirmingDelete(true)} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--line)',
                    color: '#8b8d91', borderRadius: 8, padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  }}><Trash2 size={14} /> Delete problem</button>
                </>
              )}
            </div>
          </div>
        )}

        {view === 'logbook' && (
          <LogbookScreen
            problems={shownProblems}
            ticks={boardTicks}
            climber={currentClimber}
            today={localDate()}
            sessionsToSend={mySessionsToSend}
            tab={logbookTab}
            onTabChange={setLogbookTab}
            openDays={openLogbookDays}
            onToggleDay={toggleLogbookDay}
            onOpenProblem={(problemId) => openProblem(problemId, 'logbook')}
            onPickClimber={pickClimber}
          />
        )}

        {view === 'stats' && (
          <BoardStatsScreen
            problems={shownProblems}
            ticks={boardTicks}
            projectSessions={projectSessions}
            warmups={boardWarmups}
            climberCount={climbers.length}
            today={localDate()}
            votes={boardVotes}
            photoUrl={board?.photo_url ?? null}
            onOpenProblem={(problemId) => openProblem(problemId, 'stats')}
            outlines={holdOutlines ?? NO_OUTLINES}
            holdsLoaded={holdOutlines !== null}
            pickedPoint={statsPick}
            onPickPoint={setStatsPick}
            onSplitHold={splitHold}
            onMapHolds={mapPhotoHolds}
          />
        )}

        {view === 'warmup' && (
          <WarmupScreen
            rungs={warmupRungs}
            problems={shownProblems}
            // Until a switched-to climber's sessions land, don't show the last one's.
            sessions={warmupSessions.filter((s) => s.climbed_by === currentClimber?.name)}
            climber={currentClimber}
            onFocus={setWarmupFocusId}
            onEdit={() => { setWarmupFocusId(null); setView('warmup-edit'); }}
            onStart={() => setView('warmup-run')}
            onDeleteSession={handleDeleteWarmupSession}
          />
        )}

        {view === 'warmup-edit' && (
          <WarmupEditor
            initialRungs={warmupRungs}
            problems={shownProblems}
            saving={savingWarmup}
            onSave={handleSaveWarmup}
            onCancel={() => setView('warmup')}
          />
        )}

        {view === 'warmup-run' && (
          <WarmupRun
            rungs={warmupRungs}
            problems={shownProblems}
            climberName={currentClimber?.name || ''}
            onFocus={setWarmupFocusId}
            onSend={handleWarmupSend}
            onFinish={handleFinishWarmup}
            onDiscard={() => setView('warmup')}
          />
        )}

        {view === 'settings' && (
          <SettingsScreen
            colours={colours}
            onColours={(next) => { saveColours(next); setColours(next); }}
            onResetColours={() => setColours(resetColours())}
            holdLook={holdLook}
            onHoldLook={changeHoldLook}
            onResetHoldLook={() => changeHoldLook(USUAL_HOLDS)}
            photoUrl={board?.photo_url}
            unlocked={tweaks.status === 'signed-in'}
            onUnlock={() => setUnlocking(true)}
            boardName={board ? title : null}
            onRename={async (typed) => setBoard(await saveBoardName(board.id, nameToSave(typed)))}
            hasPhoto={!!board?.photo_url}
            uploading={uploading}
            onPhotoUpload={async (e) => {
              if (!(await handlePhotoUpload(e))) return;
              // The new photo sits at the top of the board.
              scrollSpotsRef.current.list = 0;
              leaveSettingsForBoard();
            }}
            onVolumes={() => { setMarking(null); leaveFor('volumes'); }}
            moveCount={moveCount}
            hasMoved={hasMoved}
            onMoveProblems={openMoveProblems}
            onSignOut={tweaks.signOut}
          />
        )}

        {view === 'tweaks' && (
          <TweaksHub
            injuries={tweaks.injuries}
            checkins={tweaks.checkins}
            today={localDate()}
            loading={tweaks.loading}
            loadError={tweaks.loadError}
            onOpenInjury={(id) => { setInjuryId(id); leaveFor('injury'); }}
            onCheckIn={(id) => openCheckin(id)}
            onNewInjury={() => leaveFor('injury-new')}
          />
        )}

        {view === 'injury' && currentInjury && (
          <InjuryPage
            key={currentInjury.id}
            injury={currentInjury}
            injuries={tweaks.injuries}
            checkins={tweaks.checkins}
            boardDays={ownerBoardDays}
            today={localDate()}
            onCheckIn={() => openCheckin(currentInjury.id)}
            onEditCheckin={(c) => openCheckin(currentInjury.id, c)}
            onEdit={() => leaveFor('injury-edit')}
            onClose={() => setInjuryClosed(currentInjury.id, localDate())}
            onReopen={() => setInjuryClosed(currentInjury.id, null)}
            onOpenInjury={(id) => { setInjuryId(id); window.scrollTo(0, 0); }}
          />
        )}

        {view === 'injury-new' && (
          <InjuryForm
            injury={null}
            injuries={tweaks.injuries}
            checkins={tweaks.checkins}
            onSubmit={async (fields) => {
              const created = await tweaks.saveInjury(fields);
              showInjury(created.id);
              openCheckin(created.id);
            }}
            onReopenInstead={async (id) => { if (await setInjuryClosed(id, null)) showInjury(id); }}
            onCheckInInstead={(id) => { showInjury(id); openCheckin(id); }}
          />
        )}

        {view === 'injury-edit' && currentInjury && (
          <InjuryForm
            injury={currentInjury}
            injuries={tweaks.injuries}
            checkins={tweaks.checkins}
            onSubmit={async (fields) => {
              await tweaks.saveInjury(fields, currentInjury.id);
              setView('injury');
            }}
            onDelete={async () => {
              await tweaks.deleteInjury(currentInjury.id);
              // Its page is gone, so whichever opens next starts at the top.
              delete scrollSpotsRef.current.injury;
              setView('tweaks');
            }}
          />
        )}

        {view === 'volumes' && (
          <VolumesScreen
            volumes={volumes}
            photoUrl={board?.photo_url}
            marking={marking}
            saving={savingVolumes}
            onSave={handleSaveVolumes}
            onStartMarking={(m) => { window.scrollTo(0, 0); setMarking({ ...m, points: [] }); }}
            onUndoPoint={() => setMarking((m) => ({ ...m, points: m.points.slice(0, -1) }))}
            onFinishOutline={() => finishMarking(marking.points)}
            onCancelMarking={() => setMarking(null)}
          />
        )}

        {view === 'move-pick' && (
          <div>
            <h1 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: 1, margin: '0 0 4px' }}>MOVE PROBLEMS</h1>
            <p style={{ fontSize: 13, color: '#8b8d91', margin: '0 0 12px' }}>Problems are on more than one older photo. Pick one to line up with the current photo.</p>
            {older.map((o) => {
              const shot = /\/(\d{13})-/.exec(o.photoUrl)?.[1];
              return (
                <button key={o.photoUrl} onClick={() => startMove(o.photoUrl)} style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', background: 'var(--card)',
                  border: '1px solid var(--line-soft)', borderRadius: 12, padding: 8, marginBottom: 8, color: '#EDEAE3', cursor: 'pointer',
                }}>
                  <img src={o.photoUrl} alt="" style={{ width: 96, borderRadius: 8, display: 'block' }} />
                  <span style={{ fontSize: 14 }}>
                    {shot && <span style={{ display: 'block', color: '#8b8d91', fontSize: 12.5 }}>{new Date(Number(shot)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                    {o.count} {o.count === 1 ? 'problem' : 'problems'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {view === 'move-lineup' && moveFrom && board?.photo_url && (
          <LineUpScreen
            key={moveFrom}
            oldPhotoUrl={moveFrom}
            newPhotoUrl={board.photo_url}
            volumes={volumes}
            initialPairs={moveAlignment?.pairs ?? null}
            saving={savingLineUp}
            error={moveError}
            onSave={handleSaveLineUp}
          />
        )}

        {view === 'move-check' && moveAlignment && moveH && (
          <CheckScreen
            list={moveList}
            index={moveIndex}
            onIndexChange={(i) => { if (i < 0) leaveCheck(); else { setMoveError(''); setMoveIndex(i); } }}
            alignment={moveAlignment}
            H={moveH}
            colors={HOLD_COLORS}
            volumes={volumes}
            busyId={moveBusyId}
            error={moveError}
            onAccept={handleAcceptMove}
            onFix={handleFixMove}
            onPutBack={handlePutBack}
            again={checkAgain}
            onCheckAgain={handleCheckAgain}
            onLooksGood={handleLooksGood}
            onRedoLineUp={() => { setMoveError(''); setView('move-lineup'); }}
          />
        )}
      </div>
    </div>
  );
}
