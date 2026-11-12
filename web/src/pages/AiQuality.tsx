import { useQuery } from '@tanstack/react-query';
import { Brain, ShieldCheck } from 'lucide-react';
import { ResinChip } from '../components/domain';
import { Badge, Card, CardHeader, ErrorState, KV, LoadingBlock, Notice, PageHeader, StatTile, Table, Td, Th } from '../components/ui';
import { api } from '../lib/api';
import { pct } from '../lib/format';
import type { ImpactReport } from '../lib/types';

export default function AiQualityPage() {
  const status = useQuery({ queryKey: ['ai-status'], queryFn: () => api.get<{ provider: string; model: string; configured: boolean; reviewThreshold: number }>('/classifications/status') });
  const all = useQuery({ queryKey: ['impact', 'ai', 'all'], queryFn: () => api.get<ImpactReport>('/impact') });
  const live = useQuery({ queryKey: ['impact', 'ai', 'live'], queryFn: () => api.get<ImpactReport>('/impact?includeSample=false') });
  const a = all.data?.aiAccuracy;
  const l = live.data?.aiAccuracy;
  return (
    <div className="fade-in space-y-5">
      <PageHeader
        eyebrow="Responsible AI"
        title="AI quality"
        subtitle="The model's self-reported confidence is not a measured probability. We measure accuracy by comparing its answers with what recyclers verify at intake."
      />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile tone="accent" label="AI agreement with recyclers" value={pct(a?.aiAgreementPct)} sub={`${a?.verifiedSamples ?? 0} verified listings`} icon={<Brain className="h-4 w-4" />} />
        <StatTile label="After human review" value={pct(a?.finalAgreementPct)} sub="Final listed type vs verified" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatTile label="Live samples" value={l?.verifiedSamples ?? 0} sub="Created in this deployment" />
        <StatTile label="Review threshold" value={status.data ? `${Math.round(status.data.reviewThreshold * 100)}%` : '—'} sub="Below this, a person decides" />
      </div>
      <Notice tone="amber" title="Interpret with care">
        {a?.liveSamples === 0
          ? 'All verified samples here are fictional seed records. They demonstrate the measurement, not the model’s real accuracy. Live figures appear as real photos are classified and verified.'
          : 'Small samples give wide uncertainty. Treat percentages as indicative until each type has dozens of verified listings.'}
      </Notice>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Agreement by verified type" />
          {all.isLoading ? (
            <LoadingBlock />
          ) : all.error ? (
            <ErrorState error={all.error} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Verified as</Th>
                  <Th right>Listings</Th>
                  <Th right>AI correct</Th>
                  <Th right>After review</Th>
                </tr>
              </thead>
              <tbody>
                {(a?.byType ?? []).map((r) => (
                  <tr key={r.plasticType}>
                    <Td>
                      <ResinChip type={r.plasticType} size="sm" />
                    </Td>
                    <Td right mono>{r.verified}</Td>
                    <Td right mono>{pct((r.aiAgreed / r.verified) * 100)}</Td>
                    <Td right mono>{pct((r.finalAgreed / r.verified) * 100)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Calibration check by confidence band" subtitle="If confidence were calibrated, the HIGH band would agree far more often than LOW." />
          <Table>
            <thead>
              <tr>
                <Th>Model confidence</Th>
                <Th right>Listings</Th>
                <Th right>AI correct</Th>
              </tr>
            </thead>
            <tbody>
              {(a?.byBand ?? []).map((b) => (
                <tr key={b.band}>
                  <Td>{b.band}</Td>
                  <Td right mono>{b.verified}</Td>
                  <Td right mono>{pct((b.aiAgreed / b.verified) * 100)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
      <Card>
        <CardHeader title="Controls around the model" />
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 p-5">
          <KV label="Provider / model">
            {status.data?.provider} · <span className="num">{status.data?.model}</span>{' '}
            <Badge tone={status.data?.configured ? 'accent' : 'amber'}>{status.data?.configured ? 'configured' : 'not configured'}</Badge>
          </KV>
          <KV label="Where AI is used">Only to suggest the plastic type from a photo.</KV>
          <KV label="Where AI is not used">Matching, status changes, weights, rewards and CO₂ are deterministic rules.</KV>
          <KV label="Output checks">Schema-constrained JSON, validated again on the server; invalid answers are discarded and shown as unavailable.</KV>
          <KV label="Human in the loop">Low confidence, OTHER/UNKNOWN or mixed photos require the generator to choose and confirm the type. Overrides are recorded.</KV>
          <KV label="Privacy">Photos are re-encoded to strip location data. Only the image is sent to the model, never names, addresses or coordinates.</KV>
        </dl>
      </Card>
    </div>
  );
}
