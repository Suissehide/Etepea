import { Line, Page, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'

import { hexToRGBA } from '../../../../../libs/color.ts'
import {
  buildTimeAxis,
  findGaps,
  formatMinute,
  formatTimeRange,
  type PlacedSlot,
  type TimeAxis,
} from '../../../../../libs/pdfTimeGrid.ts'
import type { Slot } from '../../../../../types/slot.ts'
import {
  buildCalendarEntries,
  type ClosureData,
  type NoticeData,
  type WeekData,
} from '../programme-pdf.utils.ts'

const PAGE_PADDING = 28
const WEEK_BLOCK_MARGIN_BOTTOM = 14
const LABEL_COLUMN_WIDTH = 52
// Une demi-heure garde ainsi la place de son horaire et de sa thématique.
const HOUR_HEIGHT = 46
// Un trou de plus d'une heure, tous jours confondus, devient une
// bande « pause » de cette hauteur au lieu d'heures vides.
const GAP_MIN_MINUTES = 60
const GAP_BAND_HEIGHT = 14
// Taille unique, celle qui tient dans une demi-heure avec la thématique.
const SLOT_TIME_SIZE = 8
const SLOT_BACKGROUND_ALPHA = 0.14
// Hauteurs de ligne (police × ~1,2) et marges d'un rendez-vous, pour n'y
// écrire que ce qui tient : au-delà, react-pdf superpose les lignes.
const SLOT_THEMATIC_LINE = 8.4
const SLOT_LOCATION_LINE = 7.2
const SLOT_CHROME = 4
const TIME_LABEL_SIZE = 7
// Meme repli que l'export du planning, pour un creneau hors parcours.
const DEFAULT_SLOT_COLOR = '#94a3b8'

const styles = StyleSheet.create({
  calendarPage: {
    padding: PAGE_PADDING,
    fontFamily: 'Helvetica',
    fontSize: 8,
    color: '#1f2937',
  },
  emptyMessage: {
    fontSize: 10,
    color: '#9ca3af',
    fontStyle: 'italic',
    padding: 10,
  },
  weekBlock: {
    marginBottom: WEEK_BLOCK_MARGIN_BOTTOM,
  },
  closureBlock: {
    marginBottom: WEEK_BLOCK_MARGIN_BOTTOM,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: '#f3f4f6',
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
  },
  closureText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#4b5563',
    textAlign: 'center',
  },
  noticeBlock: {
    marginBottom: WEEK_BLOCK_MARGIN_BOTTOM,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: '#fef9c3',
    borderWidth: 0.5,
    borderColor: '#fde047',
  },
  // Une consigne fait plusieurs lignes : alignée à gauche, elle se lit mieux
  // que centrée comme la mention de fermeture.
  noticeText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#713f12',
    lineHeight: 1.4,
  },
  weekHeaderRow: {
    flexDirection: 'row',
  },
  weekTitleCell: {
    backgroundColor: '#e2e8f0',
    padding: 4,
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
  },
  weekLabelCell: {
    width: LABEL_COLUMN_WIDTH,
    backgroundColor: '#e2e8f0',
    padding: 4,
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekLabelText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#1e293b',
    textAlign: 'center',
  },
  dayHeaderCell: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    padding: 4,
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
    alignItems: 'center',
  },
  dayHeaderName: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#334155',
    textAlign: 'center',
  },
  dayHeaderDate: {
    fontSize: 7,
    color: '#64748b',
    textAlign: 'center',
  },
  timeBody: {
    flexDirection: 'row',
  },
  timeAxis: {
    width: LABEL_COLUMN_WIDTH,
    backgroundColor: '#f8fafc',
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
  },
  timeLabelText: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: TIME_LABEL_SIZE,
    fontFamily: 'Helvetica-Bold',
    color: '#475569',
    textAlign: 'center',
  },
  dayColumn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 0.5,
    borderColor: '#e5e7eb',
  },
  hourLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 0.5,
    borderColor: '#e5e7eb',
  },
  gapBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: GAP_BAND_HEIGHT,
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
    borderTopWidth: 0.5,
    borderBottomWidth: 0.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
  },
  gapMark: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 7,
    color: '#94a3b8',
    textAlign: 'center',
  },
  slotFrame: {
    position: 'absolute',
    padding: 0.75,
  },
  // Contenu centré dans les deux sens, barre de couleur à gauche.
  slotBlock: {
    flexGrow: 1,
    paddingVertical: 1,
    paddingHorizontal: 3,
    borderLeftWidth: 3,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  slotTime: {
    fontSize: SLOT_TIME_SIZE,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
    textAlign: 'center',
  },
  slotThematic: {
    textOverflow: 'ellipsis',
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: '#1f2937',
    textAlign: 'center',
  },
  slotLocation: {
    fontSize: 6,
    color: '#64748b',
    marginTop: 1,
    textAlign: 'center',
  },
})

const DAY_NAMES = ['LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI']

function WeekBlock({
  weekData,
  hideTimeAxis,
}: {
  weekData: WeekData
  hideTimeAxis?: boolean
}) {
  const axis = buildTimeAxis({
    startMinute: weekData.startMinute,
    endMinute: weekData.endMinute,
    gaps: findGaps(weekData.days, GAP_MIN_MINUTES),
    hourHeight: HOUR_HEIGHT,
    bandHeight: GAP_BAND_HEIGHT,
  })
  const bodyHeight = axis.height
  const topOf = axis.y
  const hours = axis.hours

  return (
    // Sans `wrap={false}`, react-pdf coupe volontiers la page juste après la
    // ligne d'en-tête et laisse le titre du tableau orphelin en bas de page.
    <View style={styles.weekBlock} wrap={false}>
      {/* Sans colonne d'horaires, le titre passe au-dessus des jours. */}
      {hideTimeAxis && (
        <View style={styles.weekTitleCell}>
          <Text style={styles.weekLabelText}>{weekData.weekLabel}</Text>
        </View>
      )}
      <View style={styles.weekHeaderRow}>
        {!hideTimeAxis && (
          <View style={styles.weekLabelCell}>
            <Text style={styles.weekLabelText}>{weekData.weekLabel}</Text>
          </View>
        )}
        {DAY_NAMES.map((name, i) => {
          const date = weekData.weekStart.add(i, 'day')
          return (
            <View key={name} style={styles.dayHeaderCell}>
              <Text style={styles.dayHeaderName}>{name}</Text>
              <Text style={styles.dayHeaderDate}>{date.format('DD/MM')}</Text>
            </View>
          )
        })}
      </View>

      <View style={[styles.timeBody, { height: bodyHeight }]}>
        {!hideTimeAxis && (
          <View style={styles.timeAxis}>
            {hours.map((minute) => (
              <Text
                key={minute}
                style={[
                  styles.timeLabelText,
                  // Centré sur son trait, sans déborder de l'axe.
                  {
                    top: Math.min(
                      Math.max(topOf(minute) - TIME_LABEL_SIZE / 2, 1),
                      bodyHeight - TIME_LABEL_SIZE - 3,
                    ),
                  },
                ]}
              >
                {formatMinute(minute)}
              </Text>
            ))}
            {axis.bands.map((band) => (
              <Text
                key={band.top}
                style={[styles.gapMark, { top: band.top + 2 }]}
              >
                ···
              </Text>
            ))}
          </View>
        )}
        {weekData.days.map((day, dayIdx) => (
          <View key={DAY_NAMES[dayIdx]} style={styles.dayColumn}>
            {!hideTimeAxis &&
              hours.map((minute) => (
                <View
                  key={minute}
                  style={[styles.hourLine, { top: topOf(minute) }]}
                />
              ))}
            {axis.bands.map((band) => (
              <View key={band.top} style={[styles.gapBand, { top: band.top }]}>
                <Hatch />
              </View>
            ))}
            {day.map((placed) => (
              <SlotFrame key={placed.slot.id} placed={placed} axis={axis} />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
}

const HATCH_STEP = 4
const HATCH_WIDTH = 300

function Hatch() {
  const offsets = Array.from(
    { length: (HATCH_WIDTH + GAP_BAND_HEIGHT) / HATCH_STEP },
    (_, i) => i * HATCH_STEP,
  )
  return (
    <Svg width={HATCH_WIDTH} height={GAP_BAND_HEIGHT}>
      {offsets.map((x) => (
        <Line
          key={x}
          x1={x}
          y1={0}
          x2={x - GAP_BAND_HEIGHT}
          y2={GAP_BAND_HEIGHT}
          stroke="#cbd5e1"
          strokeWidth={0.5}
        />
      ))}
    </Svg>
  )
}

function SlotFrame({ placed, axis }: { placed: PlacedSlot; axis: TimeAxis }) {
  const top = axis.y(placed.start)
  const height = axis.y(placed.end) - top
  const timeLine = SLOT_TIME_SIZE * 1.2
  // Au-delà d'une colonne, l'horaire passe sur deux lignes ; s'il n'y a plus
  // la place de la thématique, seule l'heure de début reste.
  const startOnly =
    placed.laneCount > 1 &&
    height - SLOT_CHROME < 2 * timeLine + SLOT_THEMATIC_LINE
  const free =
    height -
    SLOT_CHROME -
    (placed.laneCount > 1 && !startOnly ? 2 : 1) * timeLine
  const location = placed.slot.location?.name
  const color = placed.slot.pathway?.template?.color ?? DEFAULT_SLOT_COLOR
  const showLocation =
    location && free >= SLOT_THEMATIC_LINE + SLOT_LOCATION_LINE
  const thematicLines = Math.max(
    1,
    Math.floor(
      (free - (showLocation ? SLOT_LOCATION_LINE : 0)) / SLOT_THEMATIC_LINE,
    ),
  )

  return (
    <View
      style={[
        styles.slotFrame,
        {
          top,
          height,
          left: `${(placed.lane / placed.laneCount) * 100}%`,
          width: `${100 / placed.laneCount}%`,
        },
      ]}
    >
      <View
        style={[
          styles.slotBlock,
          {
            backgroundColor: hexToRGBA(color, SLOT_BACKGROUND_ALPHA),
            borderLeftColor: color,
          },
        ]}
      >
        <Text style={styles.slotTime}>
          {startOnly ? formatMinute(placed.start) : formatTimeRange(placed)}
        </Text>
        <Text style={[styles.slotThematic, { maxLines: thematicLines }]}>
          {placed.slot.thematic ?? ''}
        </Text>
        {showLocation && <Text style={styles.slotLocation}>{location}</Text>}
      </View>
    </View>
  )
}

function NoticeBlock({ notice }: { notice: NoticeData }) {
  return (
    <View style={styles.noticeBlock} wrap={false}>
      <Text style={styles.noticeText}>{notice.text}</Text>
    </View>
  )
}

function ClosureNotice({ closure }: { closure: ClosureData }) {
  return (
    <View style={styles.closureBlock} wrap={false}>
      <Text style={styles.closureText}>
        Service fermé du {closure.start.format('DD/MM/YYYY')} au{' '}
        {closure.end.format('DD/MM/YYYY')}
      </Text>
    </View>
  )
}

export default function CalendarPages({
  upcomingSlots,
  patientId,
  forbiddenWeekStarts,
  noticeByThematicId,
  hideTimeAxis,
}: {
  upcomingSlots: Slot[]
  patientId?: string
  forbiddenWeekStarts?: string[]
  noticeByThematicId?: Map<string, string>
  hideTimeAxis?: boolean
}) {
  const entries = buildCalendarEntries(
    upcomingSlots,
    patientId,
    forbiddenWeekStarts,
    noticeByThematicId,
  )

  if (entries.length === 0) {
    return (
      <Page size="A4" style={styles.calendarPage}>
        <Text style={styles.emptyMessage}>Aucun rendez-vous.</Text>
      </Page>
    )
  }

  return (
    <Page size="A4" style={styles.calendarPage}>
      {entries.map((entry) => {
        if (entry.kind === 'week') {
          return (
            <WeekBlock
              key={entry.weekStart.format('YYYY-MM-DD')}
              weekData={entry}
              hideTimeAxis={hideTimeAxis}
            />
          )
        }
        if (entry.kind === 'notice') {
          return <NoticeBlock key={`consigne-${entry.id}`} notice={entry} />
        }
        return (
          <ClosureNotice
            key={`fermeture-${entry.start.format('YYYY-MM-DD')}`}
            closure={entry}
          />
        )
      })}
    </Page>
  )
}
