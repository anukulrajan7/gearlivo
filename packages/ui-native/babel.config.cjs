module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // intl-messageformat (through @gearlivo/i18n) ships `static {}` class blocks, which the React Native preset
  // does not compile. Jest needs this; the Metro build in apps/mobile needs the same plugin (note for T12).
  plugins: ['@babel/plugin-transform-class-static-block'],
};
