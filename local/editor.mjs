// 浏览器保存的设置优先。使用新的浏览器配置或无痕窗口可预览首次打开的效果。
const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 980px)').matches;

export default {
  theme: 'strudelTheme',
  fontSize: 18,
  isPanelOpen: !narrow,
  isLineWrappingEnabled: narrow,
  latestCode: '', // 留空使用原版开场示例。填入自己的代码即可更换。
};
