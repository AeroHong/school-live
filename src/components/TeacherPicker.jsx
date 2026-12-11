import { useEffect, useMemo, useState } from 'react'
import { Autocomplete, Box, Button, Stack, TextField, Typography } from '@mui/material'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../lib/firebase'
import { parseEmails } from '../lib/identity'

/**
 * 발표자·담당자 추가 — 선생님 이름(또는 이메일)을 치면 우리 학교 교직원 목록에서 찾는다(스마트교무실 계정 기준).
 * 목록에 없는 분은 이메일을 그대로 쳐서 넣는다(여러 명은 쉼표로).
 * onPick([{ email, name }])
 */
export default function TeacherPicker({ sid, exclude, onPick }) {
  const [teachers, setTeachers] = useState(null)
  const [loadErr, setLoadErr] = useState(null)
  const [input, setInput] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let dead = false
    httpsCallable(functions, 'schoolLiveTeachers', { timeout: 20000 })({ sid })
      .then(({ data }) => { if (!dead) setTeachers(data?.teachers || []) })
      .catch((e) => { if (!dead) { setTeachers([]); setLoadErr(e?.message || String(e)) } })
    return () => { dead = true }
  }, [sid])

  const options = useMemo(() => (teachers || []).filter((t) => !exclude.has(t.email)), [teachers, exclude])
  const typedEmails = parseEmails(input).filter((e) => !exclude.has(e))
  const addTyped = () => {
    if (!typedEmails.length) return
    const byEmail = new Map((teachers || []).map((t) => [t.email, t]))
    onPick(typedEmails.map((e) => ({ email: e, name: byEmail.get(e)?.name || '' })))
    setInput('')
  }

  return (
    <Box>
      <Stack direction="row" spacing={1}>
        <Autocomplete
          fullWidth size="small" freeSolo clearOnBlur={false} value={null}
          // 클릭만으로는 열지 않고, 이름을 치기 시작하면 목록을 보여 준다
          open={open && !!input.trim()} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}
          options={options} loading={teachers === null}
          inputValue={input} onInputChange={(_, v, reason) => { if (reason !== 'reset') { setInput(v); if (v.trim()) setOpen(true) } }}
          getOptionLabel={(t) => (typeof t === 'string' ? t : `${t.name} ${t.email}`)}
          filterOptions={(list, { inputValue }) => {
            const q = inputValue.trim().toLowerCase()
            if (!q) return []
            return list.filter((t) => t.name.toLowerCase().includes(q) || t.email.includes(q)).slice(0, 30)
          }}
          onChange={(_, v) => {
            if (v && typeof v === 'object') { onPick([{ email: v.email, name: v.name }]); setInput('') } else if (typeof v === 'string') addTyped()
          }}
          renderOption={({ key, ...props }, t) => (
            <li key={t.email} {...props}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={700}>{t.name || '(이름 없음)'} {t.staffType && <Typography component="span" variant="caption" color="text.secondary">{t.staffType}</Typography>}</Typography>
                <Typography variant="caption" color="text.secondary">{t.email}</Typography>
              </Box>
            </li>
          )}
          noOptionsText={teachers?.length ? '일치하는 선생님이 없습니다 — 이메일을 직접 입력하세요' : '선생님 목록이 없습니다 — 이메일을 직접 입력하세요'}
          loadingText="선생님 목록 불러오는 중…"
          renderInput={(params) => <TextField {...params} placeholder="선생님 이름으로 찾기 (또는 이메일 입력)" />}
        />
        <Button variant="outlined" startIcon={<PersonAddIcon />} onClick={addTyped} disabled={!typedEmails.length} sx={{ flexShrink: 0 }}>추가</Button>
      </Stack>
      {loadErr && <Typography variant="caption" color="warning.main" component="div" mt={0.5}>선생님 목록을 불러오지 못했습니다: {loadErr} — 이메일을 직접 입력해 추가할 수 있습니다.</Typography>}
      {!loadErr && teachers?.length > 0 && <Typography variant="caption" color="text.secondary" component="div" mt={0.5}>스마트교무실에 가입한 우리 학교 교직원 {teachers.length}명 중에서 찾습니다.</Typography>}
    </Box>
  )
}
