import {
  AboutLink,
  AboutMilestone,
  AboutReport,
  AboutReports,
  AboutTimeline,
} from "../components/About";
import styles from "../components/About/about.module.css";
import { Main } from "../components/Layouts";
import { SEO } from "../components/SEO";

export default function About() {
  return (
    <>
      <SEO seo={{ title: "About", path: "/about" }} />
      <Main>
        <header>
          <h1
            className={`${styles.heading} mb-7 text-xl text-neutral-800 [font-variation-settings:'opsz'_32,_'wght'_500] sm:mb-10 dark:text-white`}
          >
            About
          </h1>
        </header>
        <AboutTimeline>
          <AboutMilestone
            year="2023"
            current
            lead={
              <>
                Currently, I lead growth at <AboutLink brand="goldsky" />, a
                realtime data infrastructure company.
              </>
            }
          >
            <p>
              That sounds boring but I promise it&#39;s not. We solve complex
              data engineering problems that enable our customers to focus on
              building awesome new products, not wrangling with their data infra
              all day.
            </p>
          </AboutMilestone>

          <AboutMilestone
            year="2020"
            lead={
              <>
                When COVID19 hit Canada, I co-founded{" "}
                <AboutLink brand="groceryhero" /> to match frontline medical
                workers with volunteer shoppers.
              </>
            }
          >
            <p>
              We made &gt;4K matches in 4 months, with over 70% of matches
              within 1km of each other. We were endorsed by notable public
              figures (eg. the mayor of Toronto, Ontario minister of health,
              deputy prime minister of Canada) and covered in major news
              networks (eg. National Post, CTV, CP24, Betakit, Global News).
            </p>
          </AboutMilestone>

          <AboutMilestone
            year="2019"
            lead={
              <>
                I built <AboutLink brand="helika" />,{" "}
                <AboutLink brand="conduit" />, and <AboutLink brand="novisto" />{" "}
                out of a $150M venture studio called{" "}
                <AboutLink brand="diagram" />.
              </>
            }
          >
            <p>
              I came up with the ideas, proved them by securing early users and
              investors, and hired the core team (CEO, CTO). These companies now
              have a combined market cap of &gt;$200M USD and employ &gt;150
              people.
            </p>
          </AboutMilestone>

          <AboutMilestone
            year="2018"
            lead={
              <>
                At the <AboutLink brand="wef" />, I led research on the impact
                of emerging tech in financial services.
              </>
            }
          >
            <p>
              I interviewed 200+ industry leaders across the globe, and
              summarized my findings in reports that have been quoted / covered
              in the Wall Street Journal, Bloomberg, and numerous other
              publications.
            </p>
            <AboutReports>
              <AboutReport href="https://www3.weforum.org/docs/WEF_Next_Gen_Data_Sharing_Financial_Services.pdf">
                The next generation of data sharing in financial services
              </AboutReport>
              <AboutReport href="https://www3.weforum.org/docs/WEF_Navigating_Uncharted_Waters_Report.pdf">
                Roadmap to responsible innovation with AI in financial services
              </AboutReport>
            </AboutReports>
          </AboutMilestone>

          <AboutMilestone
            year="2016"
            lead={
              <>
                I worked at <AboutLink brand="deloitte" /> as a strategy
                consultant, where I spent most of my time exploring open
                banking.
              </>
            }
          >
            <p>
              I helped large financial institutions in Canada, USA, and the
              Caribbean expand into new categories and launch new products.
            </p>
          </AboutMilestone>

          <AboutMilestone
            year="2014"
            lead={
              <>
                I co-founded <AboutLink brand="reach" />, a diabetes screening
                and care platform for urban slum dwellers in India.
              </>
            }
          >
            <p>
              REACH was selected as one of the top 6 teams out of 11,000+
              applicants globally to participate in an accelerator program in
              Boston. We screened over 4,500 individuals and impacted over
              90,000 citizens in India through diagnosis, treatment, and
              awareness campaigns. We pitched to former president Bill Clinton,
              Nobel laureate Muhammad Yunus, and other esteemed social
              enterprise experts.
            </p>
          </AboutMilestone>
        </AboutTimeline>
      </Main>
    </>
  );
}
