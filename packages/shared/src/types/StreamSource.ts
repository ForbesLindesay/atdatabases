export default interface StreamSource<R = any> {
  start: (controller: ReadableStreamController<R>) => any;
  pull: (controller: ReadableStreamDefaultController<R>) => any;
  cancel: () => any;
}
