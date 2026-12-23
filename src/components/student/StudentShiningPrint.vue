<template>
  <!-- Teleport 到 body 以避開列印時 #app-container display:none 的限制 -->
  <Teleport to="body">
    <div class="print-page-layout print-only">
      <!-- One sheet per stage, laid out as on the paper form (utils/shiningForm.ts) -->
      <section v-for="{ stage, rows } in SHINING_FORM" :key="stage" class="print-sheet">
        <div class="print-banner">
          <div class="print-banner-logo">{{ $t('student.shining.printBannerLogo') }}</div>
          <div class="print-banner-sub">{{ $t('student.shining.printBannerSub') }}</div>
        </div>
        <div :class="['print-stage', `print-stage-${stage}`]">
          {{ $t(`shiningForm.stage${stage}`) }}
        </div>
        <!-- The name is on the first sheet's details; the others need it too once separated -->
        <p v-if="stage !== 1" class="print-owner">
          {{ $t('student.shining.fieldName')
          }}<strong>{{ shiningProject.name || '____________' }}</strong>
        </p>

        <div v-for="(columns, r) in rows" :key="r" class="print-flex-row">
          <div v-for="(blocks, c) in columns" :key="c" class="print-col">
            <template v-for="block in blocks" :key="block === 'info' ? 'info' : block.id">
              <div v-if="block === 'info'" class="print-box">
                <h4 aria-level="3" class="print-box-title">
                  {{ $t('student.shining.basicInfoTitle') }}
                </h4>
                <p class="print-info-line">
                  <span>{{ $t('student.shining.fieldName') }}</span><strong>{{
                    shiningProject.name || '____________'
                  }}</strong>
                </p>
                <p class="print-info-line">
                  <span>{{ $t('student.shining.fieldBirthday') }}</span><strong>{{
                    shiningProject.birthday || '____________'
                  }}</strong>
                </p>
                <p class="print-info-line">
                  <span>{{ $t('student.shining.fieldChurch') }}</span><strong>{{
                    shiningProject.church || '____________'
                  }}</strong>
                </p>
                <p class="print-info-line">
                  <span>{{ $t('student.shining.fieldSchool') }}</span><strong>{{
                    shiningProject.schoolGrade || '____________'
                  }}</strong>
                </p>
              </div>
              <div v-else class="print-box" :data-section="block.id">
                <h4 aria-level="3" class="print-box-title">
                  {{ $t(`shiningForm.sections.${block.id}`) }}
                </h4>
                <template v-for="group in block.groups" :key="group.title ?? ''">
                  <h5 v-if="group.title" aria-level="4" class="print-group-title">
                    ★ {{ $t(`shiningForm.groups.${group.title}`) }}
                  </h5>
                  <div v-for="item in group.items" :key="item" class="print-check-line">
                    <span class="print-check-text"
                      >{{ itemLabel(block.category, item)
                      }}{{
                        item === 'courses30'
                          ? $t('student.shining.printCoursesHeard', { count: completedCount })
                          : ''
                      }}</span
                    >
                    <span
                      class="print-check-circle"
                      :class="{ checked: isChecked(block.category, item) }"
                      >{{ isChecked(block.category, item) ? '✓' : '' }}</span
                    >
                  </div>
                </template>
              </div>
            </template>
          </div>
        </div>

        <div class="print-signatures-row">
          <h4 aria-level="3" class="print-box-title">
            {{ $t('student.shining.printSignaturesTitle') }}
          </h4>
          <div class="print-sig-space">
            <span class="print-sig-lbl">{{ $t('student.shining.sigPastor') }}</span>
            <span class="print-sig-name">{{ assignedPastor }}</span>
          </div>
          <div class="print-sig-space">
            <span class="print-sig-lbl">{{ $t('student.shining.sigAdmin') }}</span>
          </div>
        </div>
      </section>

      <!-- The lectures, which belong to no stage -->
      <section class="print-sheet">
        <div class="print-banner">
          <div class="print-banner-logo">{{ $t('student.shining.printBannerLogo') }}</div>
          <div class="print-banner-sub">{{ $t('student.shining.printBannerSub') }}</div>
        </div>
        <p class="print-owner">
          {{ $t('student.shining.fieldName')
          }}<strong>{{ shiningProject.name || '____________' }}</strong>
        </p>

        <!-- Table 1: Character -->
        <div class="print-table-box">
          <h4 aria-level="3" class="print-table-title">
            {{ $t('student.shining.characterTitle') }}
          </h4>
          <p class="print-box-subtitle">{{ $t('student.shining.characterSubtitle') }}</p>
          <table class="print-table">
            <thead>
              <tr>
                <th>{{ $t('student.shining.colTheme') }}</th>
                <th>{{ $t('student.shining.colLecturer') }}</th>
                <th>{{ $t('student.shining.colDate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(theme, index) in characterThemes" :key="index">
                <td>✦ {{ theme }}</td>
                <td>{{ shiningProject.characterLectures[theme]?.speaker || '' }}</td>
                <td>{{ shiningProject.characterLectures[theme]?.date || '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Table 2: Coming of Age -->
        <div class="print-table-box">
          <h4 aria-level="3" class="print-table-title">
            {{ $t('student.shining.comingOfAgeTitle') }}
          </h4>
          <p class="print-box-subtitle">{{ $t('student.shining.comingOfAgeSubtitle') }}</p>
          <table class="print-table">
            <thead>
              <tr>
                <th>{{ $t('student.shining.colTheme') }}</th>
                <th>{{ $t('student.shining.colLecturer') }}</th>
                <th>{{ $t('student.shining.colDate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(theme, index) in comingOfAgeThemes" :key="index">
                <td>✦ {{ theme }}</td>
                <td>{{ shiningProject.comingOfAgeTopics[theme]?.speaker || '' }}</td>
                <td>{{ shiningProject.comingOfAgeTopics[theme]?.date || '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * 閃耀計畫的列印版：平常隱藏，按「匯出／列印」時才顯示。照紙本「SS閃耀計畫」的排列，
 * 每個階段一張，各有牧者與 SS 中央的簽名欄；不分階段的專題課另成一張。學員自己的閃耀計畫頁與
 * 教師的學員抽屜共用；未指定學員時為目前登入的學員。
 */
import { computed } from 'vue'
import { useCoursesStore } from '@/stores/courses'
import { useShiningProject } from '@/composables/useShiningProject'
import { SHINING_FORM } from '@/utils/shiningForm'

const props = defineProps<{ username?: string }>()

const coursesStore = useCoursesStore()
const {
  username,
  shiningProject,
  characterThemes,
  comingOfAgeThemes,
  completedCount,
  isChecked,
  itemLabel
} = useShiningProject(() => props.username)

const assignedPastor = computed(() =>
  coursesStore.getStudentCaretakerName(username.value, 'pastor')
)
</script>

<!-- 不使用 scoped，因為列印版 Teleport 到 body，scoped 無法命中。
     各頁面在列印時隱藏自己的畫面（見 StudentDashboard / TeacherDashboard 的 @media print） -->
<style>
/*
 * Every selector is guarded by :where(body:has(...)) so these rules only apply while a page
 * that prints the sheet is on screen. :where() adds no specificity.
 */
/* 平常瀏覽時隱藏列印模板 */
:where(body:has(.student-dashboard, .teacher-dashboard)) .print-page-layout.print-only {
  display: none;
}

@media print {
  /* 列印時強制顯示 */
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-page-layout.print-only {
    display: block !important;
  }

  /* "Name:" needs a space before the value; the Chinese full-width colon has one built in */
  :where(html:lang(en) body:has(.student-dashboard, .teacher-dashboard)) .print-info-line strong,
  :where(html:lang(en) body:has(.student-dashboard, .teacher-dashboard)) .print-owner strong {
    margin-inline-start: 0.35em;
  }
  /* English titles are longer: no wide spacing, so they stay on one line */
  :where(html:lang(en) body:has(.student-dashboard, .teacher-dashboard))
    .print-box
    .print-box-title,
  :where(html:lang(en) body:has(.student-dashboard, .teacher-dashboard))
    .print-signatures-row
    .print-box-title {
    padding-inline: 12px;
    letter-spacing: 0;
    font-size: 0.9rem;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-page-layout {
    width: 100%;
    margin: 0;
    background: white;
    color: black;
    /* the title backgrounds, which browsers leave out of prints by default */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-sheet {
    display: flex;
    flex-direction: column;
    gap: 13px;
    padding: 4px 14px;
    break-after: page;
    break-inside: avoid;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-sheet:last-child {
    break-after: auto;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-banner {
    border: 2.5px solid #000;
    border-bottom-width: 8px;
    border-radius: 40px;
    padding: 8px 36px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-banner-logo {
    font-size: 1.9rem;
    font-weight: 700;
    letter-spacing: 2px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-banner-sub {
    font-size: 0.95rem;
    font-weight: 700;
    letter-spacing: 3px;
    color: #555;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-stage {
    align-self: center;
    padding: 4px 36px;
    border: 2px solid #000;
    border-radius: 6px;
    font-size: 1.1rem;
    font-weight: 700;
    letter-spacing: 6px;
    color: white;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-stage-1 {
    background: #15803d;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-stage-2 {
    background: #1d4ed8;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-owner {
    margin: 0;
    font-size: 0.95rem;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-flex-row {
    display: flex;
    gap: 13px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-col {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 13px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-col > .print-box:last-child {
    flex-grow: 1;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-box {
    border: 2.5px solid #000;
    border-right-width: 5px;
    border-bottom-width: 6px;
    border-radius: 18px;
    padding: 12px 16px;
    background: #fff;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-box-title {
    width: fit-content;
    margin: 0 auto 10px;
    padding: 4px 22px;
    border: 2px solid #000;
    border-radius: 999px;
    background: #ebb52a;
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: 2px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-group-title {
    margin: 8px 0 2px;
    font-size: 0.95rem;
    font-weight: 700;
    color: #1d4ed8;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-info-line {
    margin: 0 0 10px;
    font-size: 0.95rem;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-check-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 3px 0;
    font-size: 0.88rem;
    font-weight: 700;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-check-circle {
    width: 20px;
    height: 20px;
    border: 1.5px solid #000;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.8rem;
    flex-shrink: 0;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-check-circle.checked {
    background: #000;
    color: #fff;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table-box {
    border: 2px solid #000;
    border-radius: 12px;
    padding: 12px 16px;
    break-inside: avoid;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table-title {
    margin: 0 0 4px;
    font-size: 1rem;
    font-weight: 700;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-box-subtitle {
    margin: 0 0 8px;
    font-size: 0.75rem;
    color: #555;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table {
    width: 100%;
    border-collapse: collapse;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table th,
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table td {
    border: 1px solid #000;
    padding: 5px 10px;
    font-size: 0.85rem;
    text-align: left;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-table th {
    background: #f2f2f2;
    font-weight: 700;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-signatures-row {
    display: flex;
    align-items: center;
    gap: 13px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-signatures-row .print-box-title {
    margin: 0;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-sig-space {
    flex: 1 1 0;
    height: 84px;
    padding: 8px 14px;
    border: 2px dashed #000;
    border-radius: 18px;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-sig-lbl {
    font-weight: 700;
  }
  :where(body:has(.student-dashboard, .teacher-dashboard)) .print-sig-name {
    margin-inline-start: 8px;
    font-size: 0.8rem;
    color: #555;
  }
}
</style>
