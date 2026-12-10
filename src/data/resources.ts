export interface Resource {
  sectionTitle: string;
  sectionContent: {
    title: string;
    listType: 'ol' | 'ul';
    listItems: {
      title: string;
      href: string;
    }[];
  }[];
}

export const resources: Resource[] = [
  {
    sectionTitle: 'Electronics Fundamentals',
    sectionContent: [
      {
        title: 'Getting Started',
        listType: 'ol',
        listItems: [
          { title: 'All About Circuits — Textbook', href: 'https://www.allaboutcircuits.com/textbook/' },
          { title: 'SparkFun Tutorials', href: 'https://learn.sparkfun.com/' },
        ],
      },
      {
        title: 'Circuit Design',
        listType: 'ol',
        listItems: [
          { title: 'The Art of Electronics (Horowitz & Hill)', href: 'https://artofelectronics.net/' },
          { title: 'EEVblog — Electronics Engineering Video Blog', href: 'https://www.eevblog.com/' },
        ],
      },
    ],
  },
  {
    sectionTitle: 'PCBs & Embedded Systems',
    sectionContent: [
      {
        title: 'PCB Design',
        listType: 'ol',
        listItems: [
          { title: 'KiCad Documentation', href: 'https://docs.kicad.org/' },
          { title: 'OSH Park — PCB Fabrication', href: 'https://oshpark.com/' },
          { title: 'PCBWay — PCB Manufacturing', href: 'https://www.pcbway.com/' },
        ],
      },
      {
        title: 'Microcontrollers & Firmware',
        listType: 'ul',
        listItems: [
          { title: 'Arduino Documentation', href: 'https://docs.arduino.cc/' },
          { title: 'ESP32 — Espressif Docs', href: 'https://docs.espressif.com/' },
          { title: 'PlatformIO — Embedded IDE', href: 'https://platformio.org/' },
        ],
      },
      {
        title: 'Communities',
        listType: 'ul',
        listItems: [
          { title: 'r/PrintedCircuitBoard', href: 'https://www.reddit.com/r/PrintedCircuitBoard/' },
          { title: 'r/esp32', href: 'https://www.reddit.com/r/esp32/' },
          { title: 'Hackaday', href: 'https://hackaday.com/' },
        ],
      },
    ],
  },
];
