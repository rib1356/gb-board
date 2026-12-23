import { supabase } from './supabaseClient';

export async function getOrCreateBoard() {
  const { data: existing, error: selectError } = await supabase
    .from('boards')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (selectError) throw selectError;
  if (existing) return existing;

  const { data: created, error: insertError } = await supabase
    .from('boards')
    .insert({ name: 'Home Board' })
    .select()
    .single();
  if (insertError) throw insertError;
  return created;
}

export async function listProblems(boardId) {
  const { data, error } = await supabase
    .from('problems')
    .select('*')
    .eq('board_id', boardId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// randomUUID needs a secure context, so it's absent when the dev server is
// opened over a plain-http LAN address on a phone -- fall back there.
const uniqueSuffix = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);

export async function uploadBoardPhoto(boardId, blob) {
  // Every upload gets its own object, and no upsert -- problems store the url
  // of the photo their holds were placed against, so re-shooting the board
  // must never change the bytes behind an older problem's url. The timestamp
  // keeps the bucket readable in upload order; the uuid makes two shots in the
  // same millisecond still distinct.
  const path = `${boardId}/${Date.now()}-${uniqueSuffix()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from('board-photos')
    .upload(path, blob, { contentType: 'image/jpeg' });
  if (uploadError) throw uploadError;

  // No `?t=` cache-buster needed: the path is unique per upload, so the url is
  // already immutable and can be cached hard.
  const { data: publicUrlData } = supabase.storage.from('board-photos').getPublicUrl(path);
  const photoUrl = publicUrlData.publicUrl;

  const { data: updated, error: updateError } = await supabase
    .from('boards')
    .update({ photo_url: photoUrl })
    .eq('id', boardId)
    .select()
    .single();
  if (updateError) throw updateError;
  return updated;
}

// Like board photos, every highlight image gets its own file and is never
// overwritten: a moved problem keeps its old highlight's url in moved_from, so
// those bytes must stay put. The path is unique, so no `?t=` cache-buster.
export async function uploadMaskFile(problemId, blob) {
  const path = `masks/${problemId}/${Date.now()}-${uniqueSuffix()}.png`;
  const { error } = await supabase.storage
    .from('board-photos')
    .upload(path, blob, { contentType: 'image/png' });
  if (error) throw error;
  return supabase.storage.from('board-photos').getPublicUrl(path).data.publicUrl;
}

export async function uploadProblemMask(problemId, blob) {
  const maskUrl = await uploadMaskFile(problemId, blob);
  const { data: updated, error: updateError } = await supabase
    .from('problems')
    .update({ mask_url: maskUrl })
    .eq('id', problemId)
    .select()
    .single();
  if (updateError) throw updateError;
  return updated;
}

// Moves a problem onto another board photo (or puts it back): its photo,
// holds, highlight and move history change together.
export async function moveProblem(id, { photo_url, holds, mask_url, moved_from }) {
  const { data, error } = await supabase
    .from('problems')
    .update({ photo_url, holds, mask_url, moved_from })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function saveBoardName(boardId, name) {
  const { data, error } = await supabase
    .from('boards')
    .update({ name })
    .eq('id', boardId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Volume sides moved by a line-up go in the same write, so a failure can't
// leave the line-up saved but the sides still on the old photo.
export async function saveAlignments(boardId, alignments, volumes = null) {
  const { data, error } = await supabase
    .from('boards')
    .update({ alignments, ...(volumes && { volumes }) })
    .eq('id', boardId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createProblem(boardId, { name, grade, setter, notes, holds, photoUrl }) {
  const { data, error } = await supabase
    .from('problems')
    .insert({
      board_id: boardId,
      name: name.trim(),
      grade: grade.trim(),
      setter: setter.trim(),
      notes: notes.trim(),
      holds,
      photo_url: photoUrl,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateProblem(id, { name, grade, setter, notes, holds }) {
  const payload = {
    name: name.trim(),
    grade: grade.trim(),
    setter: setter.trim(),
    notes: notes.trim(),
  };
  // A hold-list change invalidates any previously composited highlight image
  // -- callers that recompute one call uploadProblemMask right after this.
  if (holds !== undefined) {
    payload.holds = holds;
    payload.mask_url = null;
  }
  const { data, error } = await supabase
    .from('problems')
    .update(payload)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Sets a problem's grade and touches nothing else, so a stale copy of its
// name, setter or notes can't overwrite an edit made elsewhere.
export async function setProblemGrade(id, grade) {
  const { data, error } = await supabase
    .from('problems')
    .update({ grade })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listClimbers() {
  const { data, error } = await supabase
    .from('climbers')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw error;
  return data;
}

export async function createClimber(name) {
  const { data, error } = await supabase
    .from('climbers')
    .insert({ name: name.trim() })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listTicks(problemId) {
  const { data, error } = await supabase
    .from('ticks')
    .select('*')
    .eq('problem_id', problemId)
    .order('sent_on', { ascending: false });
  if (error) throw error;
  return data;
}

// Just enough of every send on the board to know who has sent what, without
// fetching each problem's log. Supabase hands back at most 1,000 rows a
// request (or whatever the project's cap is), so this reads a page at a time
// until one comes back empty -- ordered, so a send can't slip between pages.
const TICK_PAGE = 1000;

export async function listBoardTicks(boardId) {
  const all = [];
  for (;;) {
    const { data, error } = await supabase
      .from('ticks')
      .select('id, problem_id, sent_by, sent_on, created_at, flash, problems!inner(board_id)')
      .eq('problems.board_id', boardId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(all.length, all.length + TICK_PAGE - 1);
    if (error) throw error;
    if (data.length === 0) return all;
    all.push(...data);
  }
}

export async function listBoardVotes(boardId) {
  const all = [];
  for (;;) {
    const { data, error } = await supabase
      .from('votes')
      .select('id, problem_id, climber, grade, feel, stars, created_at, problems!inner(board_id)')
      .eq('problems.board_id', boardId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(all.length, all.length + TICK_PAGE - 1);
    if (error) throw error;
    if (data.length === 0) return all;
    all.push(...data);
  }
}

// Every project session on the board, paged like ticks and votes. Each row is
// one climber's day on one problem; who sees what is decided in the app.
export async function listBoardProjectSessions(boardId) {
  const all = [];
  for (;;) {
    const { data, error } = await supabase
      .from('project_sessions')
      .select('id, problem_id, climber, worked_on, created_at, problems!inner(board_id)')
      .eq('problems.board_id', boardId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(all.length, all.length + TICK_PAGE - 1);
    if (error) throw error;
    if (data.length === 0) return all;
    all.push(...data);
  }
}

// One tap a day: the unique key turns a second save of the same day into a no-op.
export async function addProjectSession(problemId, climber, workedOn) {
  const { error } = await supabase
    .from('project_sessions')
    .upsert({ problem_id: problemId, climber, worked_on: workedOn }, { onConflict: 'problem_id,climber,worked_on', ignoreDuplicates: true });
  if (error) throw error;
}

export async function removeProjectSession(problemId, climber, workedOn) {
  const { error } = await supabase
    .from('project_sessions')
    .delete()
    .eq('problem_id', problemId)
    .eq('climber', climber)
    .eq('worked_on', workedOn);
  if (error) throw error;
}

// A climber's one vote on a problem: a grade, stars, or both. Clearing both removes the row.
export async function saveVote(problemId, climber, { grade, feel, stars }) {
  if (grade == null && stars == null) {
    const { error } = await supabase.from('votes').delete().eq('problem_id', problemId).eq('climber', climber);
    if (error) throw error;
    return null;
  }
  const { data, error } = await supabase
    .from('votes')
    .upsert({ problem_id: problemId, climber, grade, feel: grade == null ? null : (feel ?? null), stars }, { onConflict: 'problem_id,climber' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createTick(problemId, { sentOn, notes, sentBy, flash = false }) {
  const { data, error } = await supabase
    .from('ticks')
    .insert({ problem_id: problemId, sent_on: sentOn, notes: notes.trim(), sent_by: sentBy, flash })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteTick(id) {
  const { error } = await supabase.from('ticks').delete().eq('id', id);
  if (error) throw error;
}

export async function deleteProblem(id) {
  const { error } = await supabase
    .from('problems')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function restoreProblem(id) {
  const { data, error } = await supabase
    .from('problems')
    .update({ deleted_at: null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function saveWarmup(boardId, rungs) {
  const { data, error } = await supabase
    .from('boards')
    .update({ warmup: rungs })
    .eq('id', boardId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function saveVolumes(boardId, volumes) {
  const { data, error } = await supabase
    .from('boards')
    .update({ volumes })
    .eq('id', boardId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listWarmupSessions(boardId, climberName) {
  const { data, error } = await supabase
    .from('warmup_sessions')
    .select('*')
    .eq('board_id', boardId)
    .eq('climbed_by', climberName)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return data;
}

// Everyone's warm-ups since a date, for telling their sends from the rest.
export async function listBoardWarmups(boardId, since) {
  const { data, error } = await supabase
    .from('warmup_sessions')
    .select('climbed_by, done_on, sent_ids')
    .eq('board_id', boardId)
    .gte('done_on', since);
  if (error) throw error;
  return data;
}

export async function createWarmupSession(boardId, { doneOn, climbedBy, feel, problemIds, sentIds, notes }) {
  const { data, error } = await supabase
    .from('warmup_sessions')
    .insert({ board_id: boardId, done_on: doneOn, climbed_by: climbedBy, feel, problem_ids: problemIds, sent_ids: sentIds, notes })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteWarmupSession(id) {
  const { error } = await supabase.from('warmup_sessions').delete().eq('id', id);
  if (error) throw error;
}

// An outline the hold map can draw and test: a circle with a real centre and
// radius, or a shape of three or more real points.
function usableOutline(o) {
  if (!o || typeof o !== 'object') return false;
  const finite = Number.isFinite;
  if (o.kind === 'circle') return finite(o.x) && finite(o.y) && finite(o.r) && o.r > 0;
  if (o.kind === 'shape') {
    return Array.isArray(o.points) && o.points.length >= 3
      && o.points.every((p) => Array.isArray(p) && finite(p[0]) && finite(p[1]));
  }
  return false;
}

// Hold outlines drawn on one wall photo, oldest first. A hold is just a shape
// in photo fractions; which problems use it is worked out when the map is read.
// Anyone can write this table, so a row the map can't use is left out rather
// than allowed to break Stats.
export async function listHolds(boardId, photoUrl) {
  const { data, error } = await supabase
    .from('holds')
    .select('id, outline')
    .eq('board_id', boardId)
    .eq('photo_url', photoUrl)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });
  if (error) throw error;
  return (data ?? []).filter((row) => usableOutline(row?.outline));
}

export async function addHold(boardId, photoUrl, outline) {
  const { data, error } = await supabase
    .from('holds')
    .insert({ board_id: boardId, photo_url: photoUrl, outline })
    .select('id, outline')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteHold(id) {
  const { error } = await supabase.from('holds').delete().eq('id', id);
  if (error) throw error;
}

// Every problem set on this photo, deleted ones too: a deleted problem still
// counts when working out which holds the wall has used.
export async function listPhotoProblems(boardId, photoUrl) {
  const { data, error } = await supabase
    .from('problems')
    .select('id, holds, created_at, photo_url, deleted_at')
    .eq('board_id', boardId)
    .eq('photo_url', photoUrl)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}
