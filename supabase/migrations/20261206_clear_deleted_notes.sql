-- 완전히 지운 노트의 내용 비우기 (12/6)
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 전체를 붙여 넣고 Run 을 한 번 눌러요. 여러 번 실행해도 괜찮아요.
-- 지운 노트 줄은 다른 기기에서도 지워지게 남겨 둬야 해요 (번호 · 지워졌음 · 시각).
-- 그 밖의 내용(제목 · 설교자 · 날짜 · 본문 · 분류 · 파일 크기)은 필요 없어서 비워요. 앱(12/6~)도 앞으로 이렇게 올려요.

update public.notes
set title = '', preacher = '', note_date = null, passages = '[]'::jsonb, done = false, file_bytes = 0, category_id = null
where deleted = true
  and (title <> '' or preacher <> '' or note_date is not null or passages <> '[]'::jsonb or done or file_bytes <> 0 or category_id is not null);

-- 확인: 0 이 나오면 다 비워졌어요
select count(*) as "내용이 남은 지운 노트" from public.notes
where deleted = true and (title <> '' or preacher <> '' or note_date is not null or passages <> '[]'::jsonb or category_id is not null);
