/**
 * 主题选择器：把主题库里的四套主题排成卡片，点一下立即切换并写设置。
 */
import { THEMES } from '../../../styles/themes/themes'
import { useThemeStore } from '../../../stores/useThemeStore'
import './ThemePicker.scss'

export function ThemePicker() {
  const themeId = useThemeStore((state) => state.themeId)
  const setTheme = useThemeStore((state) => state.setTheme)

  return (
    <div className="theme-picker" role="group" aria-label="选择主题">
      {THEMES.map((theme) => {
        const active = theme.id === themeId
        return (
          <button
            key={theme.id}
            type="button"
            className={`theme-card ${active ? 'theme-card--active' : ''}`.trim()}
            onClick={() => void setTheme(theme.id)}
            aria-pressed={active}
          >
            <span className="theme-card__swatch" aria-hidden="true">
              {theme.swatch.map((color) => (
                <span key={color} className="theme-card__dot" style={{ backgroundColor: color }} />
              ))}
            </span>
            <span className="theme-card__name">{theme.name}</span>
            <span className="theme-card__desc">{theme.description}</span>
            {active && <span className="theme-card__current">当前</span>}
          </button>
        )
      })}
    </div>
  )
}
