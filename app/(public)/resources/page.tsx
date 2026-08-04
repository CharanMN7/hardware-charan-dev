import { Separator } from '@/components/ui/separator';
import { ExternalLinkIcon } from 'lucide-react';

interface Resource {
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

const resources: Resource[] = [
  {
    sectionTitle: 'Electronics Fundamentals',
    sectionContent: [
      {
        title: 'Getting Started',
        listType: 'ol',
        listItems: [
          {
            title: 'All About Circuits — Textbook',
            href: 'https://www.allaboutcircuits.com/textbook/',
          },
          {
            title: 'SparkFun Tutorials',
            href: 'https://learn.sparkfun.com/',
          },
        ],
      },
      {
        title: 'Circuit Design',
        listType: 'ol',
        listItems: [
          {
            title: 'The Art of Electronics (Horowitz & Hill)',
            href: 'https://artofelectronics.net/',
          },
          {
            title: 'EEVblog — Electronics Engineering Video Blog',
            href: 'https://www.eevblog.com/',
          },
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
          {
            title: 'KiCad Documentation',
            href: 'https://docs.kicad.org/',
          },
          {
            title: 'OSH Park — PCB Fabrication',
            href: 'https://oshpark.com/',
          },
          {
            title: 'PCBWay — PCB Manufacturing',
            href: 'https://www.pcbway.com/',
          },
        ],
      },
      {
        title: 'Microcontrollers & Firmware',
        listType: 'ul',
        listItems: [
          {
            title: 'Arduino Documentation',
            href: 'https://docs.arduino.cc/',
          },
          {
            title: 'ESP32 — Espressif Docs',
            href: 'https://docs.espressif.com/',
          },
          {
            title: 'PlatformIO — Embedded IDE',
            href: 'https://platformio.org/',
          },
        ],
      },
      {
        title: 'Communities',
        listType: 'ul',
        listItems: [
          {
            title: 'r/PrintedCircuitBoard',
            href: 'https://www.reddit.com/r/PrintedCircuitBoard/',
          },
          {
            title: 'r/esp32',
            href: 'https://www.reddit.com/r/esp32/',
          },
          {
            title: 'Hackaday',
            href: 'https://hackaday.com/',
          },
        ],
      },
    ],
  },
];

export default function ResourcesPage() {
  return (
    <>
      <div className="font-light text-muted-foreground text-lg">
        <h2 className="text-4xl font-bold text-primary">Resources</h2>
        <p>Here are some useful resources I&apos;ve found while learning electronics and hardware.</p>
        <p>I&apos;ll keep updating these as I discover more.</p>
      </div>

      {resources.map((resource: Resource, index: number) => (
        <section key={index} className="font-light space-y-4 text-lg">
          <h3 className="text-2xl font-bold">{resource.sectionTitle}</h3>

          <Separator className="-mt-2" />

          {resource.sectionContent.map((sectionContent, index) => (
            <section key={index} className="font-light space-y-2">
              <h4 className="text-xl font-bold">{sectionContent.title}</h4>

              {sectionContent.listType === 'ol' ? (
                <ol className="list-decimal list-outside pl-6 space-y-2 my-1">
                  {sectionContent.listItems.map((listItem, index) => (
                    <li key={index}>
                      <a
                        href={listItem.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-blue-500 underline-offset-5"
                      >
                        {listItem.title}{' '}
                        <sup>
                          <ExternalLinkIcon className="size-3 inline" />
                        </sup>
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <ul className="list-disc list-outside pl-6 space-y-2 my-1">
                  {sectionContent.listItems.map((listItem, index) => (
                    <li key={index}>
                      <a
                        href={listItem.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-blue-500 underline-offset-5"
                      >
                        {listItem.title}{' '}
                        <sup>
                          <ExternalLinkIcon className="size-3 inline" />
                        </sup>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </section>
      ))}
    </>
  );
}
