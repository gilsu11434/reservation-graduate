# 학부실험실 예약

학부실험실 이용 안내, 이메일 로그인, 호실 예약, 내 예약 관리 및 관리자 기능을 제공하는 웹앱입니다.

## 적용된 화면

- `index.html`: 이용 안내
- `login.html`: 이메일 로그인 및 회원가입
- `reservation.html`: 지도교수님 연구실, 602·603·702·703·704·705·708호 선택, 필수 책임 동의와 주말 포함 최대 14일 기간 예약
- `my-reservation.html`: 내 예약 기간, 날짜별 안전수칙·당일 퇴실, 이용확인서
- `admin.html`: 기간 예약 연결 막대, 전체 예약 관리, 날짜 변경 및 완전 삭제
- `suggestions.html`: 제목·가린 작성자 공개, 작성자 삭제 및 비공개 사진 첨부
- `styles/style.css`: 전체 공통 디자인
- `scripts`: Supabase 연결과 페이지 기능
- `supabase-setup.sql`: 빈 Supabase 프로젝트의 기본 테이블·함수·RLS 최초 설치
- `supabase-reservation-approval-workflow.sql`: 예약·이용확인서 관리자 승인 흐름
- `supabase-graduate-date-range.sql`: 졸업생용 지도교수·연구실명·호실별 주말 포함 기간 예약 저장 함수와 검증
- `supabase-room-date-overlap-block.sql`: 기존 프로젝트에 같은 호실 날짜 중복 차단을 추가하는 업데이트 SQL
- `supabase-daily-checkout.sql`: 예약 날짜별 안전수칙 확인과 당일 퇴실 저장 기능
- `supabase-admin-reservation-date-edit.sql`: 관리자 전용 예약 시작일·종료일 변경 함수
- `supabase-admin-reservation-delete.sql`: 관리자 전용 예약 및 연결 데이터 완전 삭제 함수
- `supabase-remove-certificate-requirement.sql`: 수료증 제출·인증 절차 제거 및 기존 예약 상태 전환

## 최초 설정

1. 기존 학생용 프로젝트와 다른 새 Supabase 프로젝트를 만듭니다.
2. `SQL Editor > New query`에서 아래 파일을 한 번에 하나씩 순서대로 실행합니다.
   1. `supabase-setup.sql`
   2. `supabase-auto-approve.sql`
   3. `supabase-participant-fields.sql`
   4. `supabase-member-email.sql`
   5. `supabase-participant-daily-limit.sql`
   6. `supabase-participant-weekly-limit.sql`
   7. `supabase-reservation-window-14-days.sql`
   8. `supabase-admin-reservation-details.sql`
   9. `supabase-suggestions.sql`
   10. `supabase-storage-buckets.sql`
   11. `supabase-usage-reports-policy.sql`
   12. `supabase-reservation-approval-workflow.sql`
   13. `supabase-professor-name-validation.sql`
   14. `supabase-graduate-date-range.sql`
   15. `supabase-daily-checkout.sql`
   16. `supabase-admin-reservation-date-edit.sql`
   17. `supabase-remove-certificate-requirement.sql`
   18. `supabase-admin-reservation-delete.sql`
3. 신규 프로젝트에서는 `supabase-fix-usage-reports-created-at.sql`과 `supabase-manual-usage-report-approval.sql`을 실행하지 않습니다.
   이전 버전에서 SQL을 이미 실행했다면 `supabase-graduate-date-range.sql`, `supabase-admin-reservation-date-edit.sql`, `supabase-daily-checkout.sql`, `supabase-reservation-approval-workflow.sql`, `supabase-admin-reservation-delete.sql`을 최신 파일로 다시 실행합니다. 주말 포함 최대 14일 예약, 자동 승인과 관리자 완전 삭제가 적용됩니다. SQL 실행만으로 기존 예약 데이터가 삭제되지는 않습니다.
   기존 프로젝트에는 `supabase-room-date-overlap-block.sql`을 한 번 실행하면 같은 호실의 중복 날짜 신청이 차단됩니다. 그 밖에는 아직 실행하지 않은 최신 기능 SQL만 한 번씩 실행하면 됩니다.
   관리자 날짜 변경 기능을 추가하거나 중복 날짜 변경을 허용할 때는 최신 `supabase-admin-reservation-date-edit.sql`을 한 번 실행합니다.
   수료증 제출·인증 절차를 제거할 때는 `supabase-remove-certificate-requirement.sql`을 한 번 실행합니다.
4. Supabase의 `Authentication > Sign In / Providers > Email`에서 `Confirm email`을 켭니다.
5. `Authentication > URL Configuration`의 `Site URL`을 `https://gilsu11434.github.io/reservation-graduate/`로 설정하고, `Redirect URLs`에 `https://gilsu11434.github.io/reservation-graduate/login.html`을 추가합니다.
6. `scripts/config.js`에는 reservation-graduate 전용 Supabase URL과 Publishable key가 이미 고정되어 있습니다. reservation-student 값으로 바꾸거나 Secret key·`service_role` 키를 브라우저 코드에 넣지 않습니다.
7. VS Code에서 `index.html`을 열고 Live Server로 먼저 시험합니다.

신규 회원은 가입한 이메일로 로그인합니다. 기존 학번 기반 계정도 `profiles.email`에 저장된 이메일로 로그인할 수 있습니다.

## 이용확인서 양식

메인 페이지의 `이용확인서 양식 다운로드` 버튼을 누르면 `forms/학부실험실_이용확인서.hwp`를 내려받을 수 있습니다.
한글에서 내용을 작성한 다음 PDF·JPG·PNG 형식으로 저장하고, `내 예약` 페이지에서 제출하세요.

메인 페이지의 `예약 매뉴얼 다운로드` 버튼을 누르면 `forms/학부실험실_예약매뉴얼.pdf`를 내려받을 수 있습니다.

## 승인 진행 방식

1. 같은 호실은 예약자가 달라도 날짜가 하루라도 겹치면 신청할 수 없습니다. 한 사용자는 호실에 관계없이 같은 기간에 하나의 예약만 신청할 수 있습니다.
2. 새 예약은 관리자 승인 없이 즉시 승인되며 관리자 달력과 상세화면에는 예약정보가 그대로 표시됩니다. 관리자는 상세화면에서 시작 날짜와 종료 날짜를 변경할 수 있습니다.
3. 사용자는 예약 이용 종료 후 이용확인서를 제출합니다.
4. 관리자는 이용확인서 파일이 없어도 승인할 수 있으며, 승인하면 사용자는 다음 예약을 신청할 수 있습니다. 승인 취소 시 다음 예약 제한이 다시 적용됩니다.
5. 이용확인서는 관리자 상세화면에서 바로 보거나 내려받을 수 있습니다.
6. 관리자는 예약 상세화면에서 예약과 연결된 참여자·퇴실 기록·이용확인서를 완전히 삭제할 수 있습니다. 삭제 전 `삭제` 문구를 직접 입력해야 하며 삭제 후에는 복구할 수 없습니다.

## GitHub Pages 반영

수정 파일을 저장한 뒤 GitHub Desktop 또는 터미널에서 커밋하고 `main` 브랜치에 Push합니다. GitHub Pages가 갱신된 후 브라우저에서 강력 새로고침하세요.
