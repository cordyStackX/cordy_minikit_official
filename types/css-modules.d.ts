declare module '*.module.css' {
  const classes: { [key: string]: string };
  export default classes;
}

declare module '*.css' {
  const content: { [className: string]: string };
  export default content;
}

declare module '*.svg' {
  const asset: { src: string };
  export default asset;
}

declare module '*.png' {
  const asset: { src: string };
  export default asset;
}
