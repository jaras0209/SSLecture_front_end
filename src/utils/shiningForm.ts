/**
 * @file src/utils/shiningForm.ts
 * @description 紙本「SS閃耀計畫」兩個階段的內容：有哪些區塊、每個區塊有哪些項目、排在哪裡。
 *
 * 學員的閃耀計畫頁、教師看到的檢視與列印版都照這份清單顯示；項目的文字在語言檔的
 * `shiningForm`。後端接受的項目是同一份（ShiningService.ITEMS、docs/database_schema.md 2.9），
 * 增減項目時兩邊一起改。
 *
 * 項目存放的分類（`faithPhase1`、`faithPhase2`、`advancedChallenges`）比畫面上的區塊粗：
 * 進階挑戰自成一類，其餘依階段。
 */

export const SHINING_ITEMS = {
  faithPhase1: [
    'worship',
    'prayer',
    'independent',
    'reply',
    'share',
    'readMatthew',
    'readMark',
    'readLuke',
    'readJohn',
    'readActs',
    'readRomans',
    'personAbraham',
    'personJacob',
    'personJoseph',
    'personMoses',
    'personDavid',
    'personDaniel',
    'personEsther',
    'personJob',
    'personPeter',
    'personPaul',
    'eduWorship',
    'eduOffering',
    'eduPrayer',
    'eduAffection'
  ],
  faithPhase2: [
    'courses30',
    'morningWorship',
    'churchService',
    'wednesday',
    'copySermon',
    'readOldTestament',
    'readNewTestament',
    'bringFriend',
    'eduDeacon',
    'eduRelationships',
    'eduWolmyeongdong'
  ],
  advancedChallenges: ['bookVietnamWar', 'bookPath', 'bookSaved', 'witness']
} as const

export type ShiningCategory = keyof typeof SHINING_ITEMS
export type ShiningItem<C extends ShiningCategory = ShiningCategory> =
  (typeof SHINING_ITEMS)[C][number]

export type ShiningSectionId =
  | 'indicators'
  | 'reading'
  | 'people'
  | 'basics'
  | 'evangelism'
  | 'education'
  | 'advancedEducation'
  | 'advanced'

/** 一個區塊（紙本上一個黃色標題的框）；groups 為區塊內的小標，多數區塊只有一組、沒有小標 */
export interface ShiningSection {
  id: ShiningSectionId
  category: ShiningCategory
  groups: { title?: 'books' | 'witnessing'; items: readonly ShiningItem[] }[]
}

/** 一個階段：由上而下的列，每列由左而右的欄，每欄由上而下的區塊（'info' 為基本資料） */
export interface ShiningStage {
  stage: 1 | 2
  rows: (ShiningSection | 'info')[][][]
}

const section = (
  id: ShiningSectionId,
  category: ShiningCategory,
  ...items: ShiningItem[]
): ShiningSection => ({ id, category, groups: [{ items }] })

const phase1 = SHINING_ITEMS.faithPhase1
const phase2 = SHINING_ITEMS.faithPhase2
const startingWith = (items: readonly ShiningItem[], prefix: string) =>
  items.filter((item) => item.startsWith(prefix))

export const SHINING_FORM: ShiningStage[] = [
  {
    stage: 1,
    rows: [
      [['info'], [section('indicators', 'faithPhase1', ...phase1.slice(0, 5))]],
      [
        [section('reading', 'faithPhase1', ...startingWith(phase1, 'read'))],
        [section('people', 'faithPhase1', ...startingWith(phase1, 'person'))],
        [section('basics', 'faithPhase1', ...startingWith(phase1, 'edu'))]
      ]
    ]
  },
  {
    stage: 2,
    rows: [
      [
        [section('indicators', 'faithPhase2', ...phase2.slice(0, 5))],
        [
          section('reading', 'faithPhase2', ...startingWith(phase2, 'read')),
          section('evangelism', 'faithPhase2', 'bringFriend')
        ]
      ],
      [
        [
          section('education', 'faithPhase2', 'eduDeacon', 'eduRelationships'),
          section('advancedEducation', 'faithPhase2', 'eduWolmyeongdong')
        ],
        [
          {
            id: 'advanced',
            category: 'advancedChallenges',
            groups: [
              { title: 'books', items: ['bookVietnamWar', 'bookPath', 'bookSaved'] },
              { title: 'witnessing', items: ['witness'] }
            ]
          }
        ]
      ]
    ]
  }
]

/** 項目是書卷、人名等幾個字的區塊：可以並排，不必一項一行 */
export function hasShortItems(section: ShiningSection): boolean {
  return ['reading', 'people', 'basics'].includes(section.id)
}

/** 一個階段的所有勾選區塊，依紙本順序 */
export function sectionsOf(stage: ShiningStage): ShiningSection[] {
  return stage.rows.flat(2).filter((s): s is ShiningSection => s !== 'info')
}
